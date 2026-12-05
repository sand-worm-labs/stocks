// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {AbstractCallback} from "reactive-lib/abstract-base/AbstractCallback.sol";

import {IERC20Minimal} from "../interfaces/IERC20Minimal.sol";
import {ICLPool} from "../interfaces/ICLPool.sol";
import {ISlipstreamRouter} from "../interfaces/ISlipstreamRouter.sol";
import {SafeToken} from "../libraries/SafeToken.sol";
import {VaultExtras} from "./VaultExtras.sol";
import {VaultMath} from "./VaultMath.sol";

/// @notice One strategy's money: USDC and the tokenized stocks it was researched for, with the strategy's rules written into the contract. Nothing
/// that moves the money can break a rule, whoever asks. See docs/vault.md for the design and what it does not do.
/// @dev Personal vault. The rules past the limits and stops are in `VaultExtras`. A reactive contract the owner names with `setReactive` may call
/// `onReactiveCallback`, which only ever does what the rules already allow: exits that are due and buys of money waiting. It is also the only way a
/// signal gets in (`onReactiveSignal`).
/// Automation (the executor and the reactive contract) can't trade at will: it can only put deposited money into the stocks, once, and sell when a
/// rule says to. So whoever holds a key of ours can't go round and round the pools with the owner's money.
/// @dev The person who deploys it is the owner and may always take everything out; the rules limit what automation (the
/// executor, and the reactive stop) can do, never the owner. The rules are fixed at deployment. UNAUDITED: the deposit ceiling below is what
/// bounds the loss until it has been.
contract StrategyVault is AbstractCallback, VaultExtras {
    using SafeToken for IERC20Minimal;

    // ------------------------------------------------------------------------------------------------------------------------ types

    /// @dev The strategy's rules, as the app has them (apps/web/src/lib/rules/spec.ts). A percentage is in basis points (2500 is 25%), and 0 for a
    /// rule that is optional means it is off.
    struct Rules {
        uint256 budget; // most USDC the vault's value may be made up to by deposits ("never put in more than")
        uint16 maxWeightBps; // most one stock may be of the vault's value, after a buy
        uint256 minPoolDepth; // least USDC a stock's pool must hold to be traded
        uint16 maxSlippageBps; // how far below the price a trade may land
        uint16 stopLossBps; // sell a stock that has fallen this far below what was paid for it
        uint16 takeProfitBps; // sell a stock that has risen this far above what was paid for it
        uint16 portfolioStopBps; // sell everything when the vault has fallen this far from its high
        uint32 pauseSeconds; // how long to stay in cash after the portfolio stop
        bool approvalRequired; // buys and sells wait for the owner's OK (exits never do)
    }

    struct StockSetup {
        address token;
        address pool;
        address router;
        int24 tickSpacing;
    }

    struct Stock {
        IERC20Minimal token;
        ICLPool pool;
        ISlipstreamRouter router;
        int24 tickSpacing;
        bool usdcIsToken0;
        bool isListed;
        uint256 unit; // one whole token in its smallest units
    }

    // ------------------------------------------------------------------------------------------------------------------------ limits
    // Ceilings no rule can go past, whatever the person chose.

    uint256 public constant DEPOSIT_CEILING = 1_000e6; // USDC, until this has been audited
    uint16 public constant MAX_SLIPPAGE_CEILING_BPS = 200;
    uint256 public constant MAX_STOCKS = 6;
    uint256 public constant MAX_TRADE_OF_DEPTH_BPS = 100; // one trade may be at most 1% of the pool's depth
    uint256 public constant MIN_TRADE = 1e6; // $1
    uint32 public constant TWAP_WINDOW = 30 minutes;
    uint256 public constant MAX_TICK_GAP = 200; // about 2%: how far the price may be from its recent average before it is not trusted
    uint32 public constant MAX_PAUSE = 365 days;
    uint256 public constant VERSION = 3;

    /// @dev Why a stock is being sold
    uint8 public constant STOP_LOSS = 1;
    uint8 public constant TRAILING_STOP = 2;
    uint8 public constant SELL_BY = 3;
    uint8 public constant TAKE_PROFIT = 4;
    uint8 public constant LIMIT_SELL = 5;
    uint8 public constant SELL_SIGNAL = 6;
    uint8 public constant FALL_SIGNAL = 7;

    // ------------------------------------------------------------------------------------------------------------------------ state

    event Deposited(uint256 amount);
    event Withdrawn(address indexed token, uint256 amount);
    event Bought(address indexed stock, uint256 usdcSpent, uint256 stockReceived);
    event Sold(address indexed stock, uint256 stockSold, uint256 usdcReceived);
    event StopLossHit(address indexed stock, uint256 value, uint256 cost);
    event TakeProfitHit(address indexed stock, uint256 value, uint256 cost);
    event PortfolioStopHit(uint256 value, uint256 high, uint256 pausedUntil);
    event TradeApproved(bytes32 indexed id);
    event ExecutorChanged(address indexed executor);
    event ExitStarted(address indexed stock, uint8 reason, uint256 amount);
    event ReactiveChanged(address indexed reactive);
    event BuyingApproved(uint256 amount);

    error NotOwner();
    error NoOwner();
    error NotItself();
    error NotTheReactiveContract(address given);
    error UseTheWithdrawals();
    error NotOwnerOrExecutor();
    error NotExecutor();
    error Reentered();
    error NotListed(address token);
    error OverBudget(uint256 valueAfter, uint256 budget);
    error TradeTooSmall();
    error MoreThanWaiting(uint256 amount, uint256 waiting);
    error TradeTooLarge(uint256 amount, uint256 most);
    error PoolTooShallow(uint256 depth, uint256 least);
    error SlippageTooLoose(uint256 minOut, uint256 floor);
    error OverWeight(uint256 weightBps, uint256 most);
    error Paused(uint256 until);
    error NotApproved(bytes32 id);
    error PriceOutOfLine(address stock);
    error ConditionNotMet();
    error NothingToSell();
    error MoreThanTheWhole(uint256 part, uint256 whole);
    error StockCountOutOfRange(uint256 count, uint256 most);
    error BudgetOutOfRange(uint256 budget, uint256 ceiling);
    error MaxWeightOutOfRange(uint256 weightBps);
    error SlippageOverCeiling(uint256 slippageBps, uint256 ceiling);
    error StopNeverFires(uint256 stopBps);
    error PauseTooLong(uint256 pause, uint256 most);
    error ListedTwice(address token);
    error PoolIsNotThisStock(address token);
    error RouterIsNotForThisPool(address token);
    error WrongTickSpacing(address token, int24 given, int24 actual);

    IERC20Minimal public immutable usdc;
    address public immutable owner;
    address public executor;
    Rules public rules;

    address[] public stockList;
    mapping(address => Stock) private stocks;

    /// @notice What the stock a vault holds cost, in USDC: the basis a stop-loss and a take-profit are measured from
    mapping(address => uint256) public costBasis;
    /// @notice The most the vault has been worth since it began, less what was taken out: what the portfolio stop is measured from
    uint256 public highWatermark;
    uint256 public pausedUntil;
    mapping(bytes32 => uint256) public approvals;
    /// @notice USDC the owner has said may be spent on buying, when the rules ask for their OK
    uint256 public approvedToBuy;
    /// @notice Deposited money still to be put into each stock
    mapping(address => uint256) public owed;
    /// @notice A stock a stop or a sale rule has sold, which new money does not buy again
    mapping(address => bool) public isSoldOut;
    /// @notice How much of a stock is still to be sold by an exit that began: a large one goes in pieces, so the pool can take it
    mapping(address => uint256) public leaving;
    /// @notice The highest a token of the stock has been worth since it was bought, in USDC: what a trailing stop is measured from
    mapping(address => uint256) public peakPrice;
    mapping(address => uint64) public heldSince;
    /// @notice The owner's reactive contract on the Reactive Network
    address public reactive;
    bool private locked;

    // ------------------------------------------------------------------------------------------------------------------------ setup

    /// @param owner_ Who the vault is for. Said here and not taken from the sender, so that a factory can make a vault for someone
    /// @param callbackSender The Reactive callback proxy of this chain, the only address that may trigger an exit on the owner's reactive contract's behalf
    constructor(
        address owner_,
        address callbackSender,
        address usdc_,
        address executor_,
        Rules memory rules_,
        StockSetup[] memory setups,
        MoreRules memory more
    ) payable AbstractCallback(callbackSender) {
        if (owner_ == address(0)) revert NoOwner();
        owner = owner_;
        usdc = IERC20Minimal(usdc_);
        executor = executor_;
        _checkRules(rules_);
        rules = rules_;

        if (setups.length == 0 || setups.length > MAX_STOCKS) revert StockCountOutOfRange(setups.length, MAX_STOCKS);
        for (uint256 i = 0; i < setups.length; i++) {
            _listStock(setups[i]);
        }
        _setMoreRules(more, stockList);
        emit ExecutorChanged(executor_);
    }

    function _checkRules(Rules memory r) private pure {
        if (r.budget == 0 || r.budget > DEPOSIT_CEILING) revert BudgetOutOfRange(r.budget, DEPOSIT_CEILING);
        if (r.maxWeightBps == 0 || r.maxWeightBps > BPS) revert MaxWeightOutOfRange(r.maxWeightBps);
        if (r.maxSlippageBps == 0 || r.maxSlippageBps > MAX_SLIPPAGE_CEILING_BPS) {
            revert SlippageOverCeiling(r.maxSlippageBps, MAX_SLIPPAGE_CEILING_BPS);
        }
        if (r.stopLossBps >= BPS) revert StopNeverFires(r.stopLossBps);
        if (r.portfolioStopBps >= BPS) revert StopNeverFires(r.portfolioStopBps);
        if (r.pauseSeconds > MAX_PAUSE) revert PauseTooLong(r.pauseSeconds, MAX_PAUSE);
    }

    /// @dev A stock is listed only if everything the vault will rely on about its pool checks out now: the pool is of this token and USDC, the router
    /// is the one that trades that pool's factory, and the pool has enough history for the average price
    function _listStock(StockSetup memory setup) private {
        if (stocks[setup.token].isListed) revert ListedTwice(setup.token);

        ICLPool pool = ICLPool(setup.pool);
        address token0 = pool.token0();
        address token1 = pool.token1();
        bool usdcIsToken0 = token0 == address(usdc);
        if (!(usdcIsToken0 && token1 == setup.token) && !(token1 == address(usdc) && token0 == setup.token)) {
            revert PoolIsNotThisStock(setup.token);
        }
        if (ISlipstreamRouter(setup.router).factory() != pool.factory()) {
            revert RouterIsNotForThisPool(setup.token);
        }
        if (pool.tickSpacing() != setup.tickSpacing) {
            revert WrongTickSpacing(setup.token, setup.tickSpacing, pool.tickSpacing());
        }

        stocks[setup.token] = Stock({
            token: IERC20Minimal(setup.token),
            pool: pool,
            router: ISlipstreamRouter(setup.router),
            tickSpacing: setup.tickSpacing,
            usdcIsToken0: usdcIsToken0,
            isListed: true,
            unit: 10 ** IERC20Minimal(setup.token).decimals()
        });
        stockList.push(setup.token);
        // Reverts if the pool can't give an average over the window
        _price(stocks[setup.token]);
    }

    // ------------------------------------------------------------------------------------------------------------------------ access

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyExecutor() {
        if (msg.sender != executor) revert NotExecutor();
        _;
    }

    modifier onlyOwnerOrExecutor() {
        if (msg.sender != owner && msg.sender != executor) revert NotOwnerOrExecutor();
        _;
    }

    modifier nonReentrant() {
        if (locked) revert Reentered();
        locked = true;
        _;
        locked = false;
    }

    // ------------------------------------------------------------------------------------------------------------------------ owner

    /// @notice Puts USDC in. Refused if it would make the vault worth more than the budget.
    function deposit(uint256 amount) external onlyOwner nonReentrant {
        _checkDeposit(amount);
        uint256 valueAfter = totalValue() + amount;
        if (valueAfter > rules.budget) revert OverBudget(valueAfter, rules.budget);
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        highWatermark += amount;
        _owe(amount);
        emit Deposited(amount);
    }

    /// @notice A deposit that leaves the stops reading as they did: the high rises by the same part as the value, for pooled money.
    /// @dev `deposit` adds the amount to the high, which after a fall makes the fall look smaller. That is the owner's own choice with their own
    /// money, and not something a newcomer to a fund may do to those already in it.
    function depositInProportion(uint256 amount) external onlyOwner nonReentrant {
        _checkDeposit(amount);
        uint256 value = totalValue();
        if (value + amount > rules.budget) revert OverBudget(value + amount, rules.budget);
        uint256 high = _max(highWatermark, value);
        highWatermark = value == 0 ? amount : high + (high * amount) / value;
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        _owe(amount);
        emit Deposited(amount);
    }

    function _checkDeposit(uint256 amount) private view {
        if (maxPerBuy != 0 && amount > maxPerBuy) revert OverMaxPerBuy(amount, maxPerBuy);
    }

    /// @dev New money is owed to the stocks in equal parts; the part of a stock that has been sold out is none of it
    function _owe(uint256 amount) private {
        uint256 count;
        for (uint256 i = 0; i < stockList.length; i++) {
            if (!isSoldOut[stockList[i]]) count++;
        }
        if (count == 0) return;
        for (uint256 i = 0; i < stockList.length; i++) {
            if (!isSoldOut[stockList[i]]) owed[stockList[i]] += amount / count;
        }
    }

    /// @notice Takes USDC out. Always allowed, and it needs no price.
    function withdrawUsdc(uint256 amount) external onlyOwner nonReentrant {
        highWatermark -= _min(highWatermark, amount);
        usdc.safeTransfer(owner, amount);
        emit Withdrawn(address(usdc), amount);
    }

    /// @notice Takes some of a stock out. Always allowed, and it needs no price: the stock's cost leaves with it.
    function withdrawStock(address token, uint256 amount) external onlyOwner nonReentrant {
        Stock storage stock = _listed(token);
        uint256 held = stock.token.balanceOf(address(this));
        uint256 costLeaving = held == 0 ? 0 : (costBasis[token] * _min(amount, held)) / held;
        costBasis[token] -= costLeaving;
        highWatermark -= _min(highWatermark, costLeaving);
        stock.token.safeTransfer(owner, amount);
        emit Withdrawn(token, amount);
    }

    /// @notice Sends `part` of `whole` of everything, USDC and each stock, to `to`. Needs no price.
    /// @dev The costs and the high go down by the same part, so the stops read what is left as they read the whole. Taking stocks out one at a
    /// time lowers the high by what they cost, which after a gain would make a fund's leaver look like a fall to those who stay.
    function withdrawPart(uint256 part, uint256 whole, address to) external onlyOwner nonReentrant {
        if (part > whole) revert MoreThanTheWhole(part, whole);
        highWatermark -= (highWatermark * part) / whole;
        _send(usdc, (usdc.balanceOf(address(this)) * part) / whole, to);

        for (uint256 i = 0; i < stockList.length; i++) {
            address token = stockList[i];
            costBasis[token] -= (costBasis[token] * part) / whole;
            owed[token] -= (owed[token] * part) / whole;
            leaving[token] -= (leaving[token] * part) / whole;
            IERC20Minimal stock = IERC20Minimal(token);
            _send(stock, (stock.balanceOf(address(this)) * part) / whole, to);
        }
    }

    function _send(IERC20Minimal token, uint256 amount, address to) private {
        if (amount == 0) return;
        token.safeTransfer(to, amount);
        emit Withdrawn(address(token), amount);
    }

    /// @notice Gets back any other token sent here by mistake. USDC and the listed stocks go through the withdrawals above.
    function rescue(address token, uint256 amount) external onlyOwner nonReentrant {
        if (token == address(usdc) || stocks[token].isListed) revert UseTheWithdrawals();
        IERC20Minimal(token).safeTransfer(owner, amount);
    }

    function setExecutor(address executor_) external onlyOwner {
        executor = executor_;
        emit ExecutorChanged(executor_);
    }

    /// @notice Names the reactive contract that may call `onReactiveCallback`; zero turns that off
    function setReactive(address reactive_) external onlyOwner {
        reactive = reactive_;
        emit ReactiveChanged(reactive_);
    }

    /// @notice The OK to spend this much USDC on buying, when the rules ask for it. It replaces what was approved before.
    function approveBuying(uint256 amount) external onlyOwner {
        approvedToBuy = amount;
        emit BuyingApproved(amount);
    }

    /// @notice The OK for one buy, when the rules ask for it. `side` is 0 for a buy; `amount` is USDC. Sales never wait for an OK.
    function approveTrade(uint8 side, address stock, uint256 amount) external onlyOwner {
        bytes32 id = tradeId(side, stock, amount);
        approvals[id] += 1;
        emit TradeApproved(id);
    }

    function tradeId(uint8 side, address stock, uint256 amount) public pure returns (bytes32) {
        return keccak256(abi.encode(side, stock, amount));
    }

    // ------------------------------------------------------------------------------------------------------------------------ trading

    /// @notice Puts some of the USDC waiting for a stock into it, if every rule allows it
    function buy(address token, uint256 usdcIn, uint256 minOut) external onlyExecutor nonReentrant {
        _buy(token, usdcIn, minOut);
    }

    /// @notice Puts the money that is waiting into the stocks, as far as the rules and the pools allow now. What can't be bought yet waits.
    function invest() external onlyOwnerOrExecutor nonReentrant {
        _investAll();
    }

    function _buy(address token, uint256 usdcIn, uint256 minOut) private {
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp < pausedUntil) revert Paused(pausedUntil);
        Stock storage stock = _listed(token);
        if (usdcIn < MIN_TRADE) revert TradeTooSmall();
        _checkMayBuy(token);
        _checkInvested(usdcIn);
        // Each dollar put in is bought with once: money from a sale stays in cash until the owner puts it in again
        if (usdcIn > owed[token]) revert MoreThanWaiting(usdcIn, owed[token]);
        _useBuyApproval(token, usdcIn);

        uint160 sqrtPrice = _price(stock);
        _checkDepthAndSize(stock, usdcIn, sqrtPrice);
        _checkSlippage(minOut, VaultMath.stockFor(usdcIn, sqrtPrice, stock.usdcIsToken0));

        bool isNewHolding = stock.token.balanceOf(address(this)) == 0;
        uint256 received = _swap(stock, address(usdc), token, usdcIn, minOut);
        _checkLimitPrice(stock, usdcIn, received);
        costBasis[token] += usdcIn;
        owed[token] -= usdcIn;
        if (isNewHolding) {
            heldSince[token] = uint64(block.timestamp);
            peakPrice[token] = 0;
        }
        _notePeak(stock);

        uint256 total = totalValue();
        uint256 weight = (_stockValue(stock) * BPS) / total;
        if (weight > rules.maxWeightBps) revert OverWeight(weight, rules.maxWeightBps);
        highWatermark = _max(highWatermark, total);
        emit Bought(token, usdcIn, received);
    }

    function _investedAtCost() private view returns (uint256 cost) {
        for (uint256 i = 0; i < stockList.length; i++) {
            cost += costBasis[stockList[i]];
        }
    }

    function _checkInvested(uint256 usdcIn) private view {
        if (maxInvested == 0) return;
        uint256 after_ = _investedAtCost() + usdcIn;
        if (after_ > maxInvested) revert OverMaxInvested(after_, maxInvested);
    }

    /// @dev What was really paid for one token, the pool's fee and the buy's own size included
    function _checkLimitPrice(Stock storage stock, uint256 usdcIn, uint256 received) private view {
        uint256 limit = limitBuyOf[address(stock.token)];
        if (limit == 0) return;
        uint256 paid = (usdcIn * stock.unit) / received;
        if (paid > limit) revert OverLimitPrice(paid, limit);
    }

    /// @dev How much of what is owed to a stock to buy now. A buy moves the price against itself, so it is at most half the largest that would
    /// still pass the slippage rule; a rest too small to trade goes with it.
    function _amountToBuy(Stock storage stock) private view returns (uint256 amount) {
        address token = address(stock.token);
        amount = _min(owed[token], usdc.balanceOf(address(this)));
        uint256 piece = _piece(usdc.balanceOf(address(stock.pool)));
        if (amount >= piece + MIN_TRADE) amount = piece;
        amount = _min(amount, (_depth(stock, _price(stock)) * MAX_TRADE_OF_DEPTH_BPS) / BPS);
        if (maxInvested != 0) {
            uint256 cost = _investedAtCost();
            amount = _min(amount, maxInvested > cost ? maxInvested - cost : 0);
        }
        if (rules.approvalRequired) amount = _min(amount, approvedToBuy);
    }

    /// @dev Half the largest trade whose own price impact stays within the slippage rule, for a pool holding `reserve` of what goes in
    function _piece(uint256 reserve) private view returns (uint256) {
        return (reserve * rules.maxSlippageBps) / (BPS - rules.maxSlippageBps) / 2;
    }

    function _investAll() private {
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp < pausedUntil || !isBuyingDay()) return;
        for (uint256 i = 0; i < stockList.length; i++) {
            if (owed[stockList[i]] < MIN_TRADE) continue;
            // A buy the rules or the pool refuse is left for later, and does not stop the others
            try this.buyOwed(stockList[i]) {} catch {}
        }
    }

    /// @dev Only the vault itself: apart so that `_investAll` can carry on past one that fails
    function buyOwed(address token) external {
        if (msg.sender != address(this)) revert NotItself();
        Stock storage stock = _listed(token);
        uint256 amount = _amountToBuy(stock);
        if (amount < MIN_TRADE) return;
        uint256 expected = VaultMath.stockFor(amount, _price(stock), stock.usdcIsToken0);
        _buy(token, amount, (expected * (BPS - rules.maxSlippageBps)) / BPS);
    }

    // ------------------------------------------------------------------------------------------------------------------------ exits
    // An exit is allowed only while its condition holds, and the vault checks that itself from the pool's price (the signalled sales: from what the
    // app sent through the reactive contract). Whoever triggers it (the reactive contract, the executor, or the owner) can therefore not make it
    // sell when it should not. Exits never wait for an OK. An exit too large for the pool goes in pieces, one for each call.

    /// @notice Called by the owner's reactive contract through the Reactive callback proxy: records new highs, makes the exits that are due and puts
    /// waiting money to work. Calling it again does nothing that is not due.
    function onReactiveCallback(address rc) external authorizedSenderOnly nonReentrant {
        _checkReactive(rc);
        _runRules();
    }

    /// @notice A signal from the app, passed on by the owner's reactive contract: takes it in and acts on the rules at once. See `VaultExtras`.
    function onReactiveSignal(address rc, address stock, uint8 code, int256 value, uint64 asOf)
        external
        authorizedSenderOnly
        nonReentrant
    {
        _checkReactive(rc);
        _listed(stock);
        _recordSignal(stock, code, value, asOf);
        _runRules();
    }

    function _checkReactive(address rc) private view {
        if (rc == address(0) || rc != reactive) revert NotTheReactiveContract(rc);
    }

    /// @notice The same, for the owner or executor to call when the reactive contract is not around
    function runRules() external onlyOwnerOrExecutor nonReentrant {
        _runRules();
    }

    function exitStock(address token) external onlyOwnerOrExecutor nonReentrant {
        Stock storage stock = _listed(token);
        if (leaving[token] == 0 && (stock.token.balanceOf(address(this)) == 0 || costBasis[token] == 0)) {
            revert NothingToSell();
        }
        if (!_tryExit(stock)) revert ConditionNotMet();
    }

    function exitAll() external onlyOwnerOrExecutor nonReentrant {
        _exitAll();
    }

    /// @notice Records a new high, if the vault or a stock is worth more than it has been. Anyone may call it.
    function poke() public {
        for (uint256 i = 0; i < stockList.length; i++) {
            Stock storage stock = stocks[stockList[i]];
            if (stock.token.balanceOf(address(this)) != 0) _notePeak(stock);
        }
        highWatermark = _max(highWatermark, totalValue());
    }

    function _runRules() private {
        // A stock whose price can't be trusted just now stops its own step only
        try this.poke() {} catch {}
        if (rules.portfolioStopBps != 0) {
            try this.stopPortfolio() {} catch {}
        }
        for (uint256 i = 0; i < stockList.length; i++) {
            try this.exitIfDue(stockList[i]) {} catch {}
        }
        _investAll();
    }

    /// @dev Only the vault itself, as `buyOwed`
    function stopPortfolio() external {
        if (msg.sender != address(this)) revert NotItself();
        _exitAll();
    }

    /// @dev Only the vault itself, as `buyOwed`
    function exitIfDue(address token) external {
        if (msg.sender != address(this)) revert NotItself();
        _tryExit(_listed(token));
    }

    /// @dev Carries on an exit that began, or starts the one that is due. False when there is nothing to do.
    function _tryExit(Stock storage stock) private returns (bool) {
        address token = address(stock.token);
        uint256 held = stock.token.balanceOf(address(this));
        if (held == 0) return false;
        if (leaving[token] != 0) {
            _sellPiece(stock);
            return true;
        }
        if (costBasis[token] == 0) return false;

        uint256 value = _stockValue(stock);
        uint8 reason = _exitReason(stock, value, held);
        if (reason == 0) return false;
        _startExit(stock, reason, value, held);
        _sellPiece(stock);
        return true;
    }

    /// @dev Protective exits first: they do not wait for the least holding time
    function _exitReason(Stock storage stock, uint256 value, uint256 held) private view returns (uint8) {
        address token = address(stock.token);
        uint256 cost = costBasis[token];
        uint256 price = (value * stock.unit) / held;
        if (rules.stopLossBps != 0 && value * BPS <= cost * (BPS - rules.stopLossBps)) return STOP_LOSS;
        uint256 peak = peakPrice[token];
        if (trailingStopBps != 0 && peak != 0 && price * BPS <= peak * (BPS - trailingStopBps)) return TRAILING_STOP;
        // forge-lint: disable-next-line(block-timestamp)
        if (sellAfter != 0 && block.timestamp >= sellAfter) return SELL_BY;

        if (!_isHeldLongEnough(token)) return 0;
        if (rules.takeProfitBps != 0 && value * BPS >= cost * (BPS + rules.takeProfitBps)) return TAKE_PROFIT;
        if (limitSellOf[token] != 0 && price >= limitSellOf[token]) return LIMIT_SELL;

        if (sellsOnSignal && _isSaleDue(token, SELL_DUE)) return SELL_SIGNAL;
        if (fallSellBps != 0 && _isSaleDue(token, FALL_DUE)) return FALL_SIGNAL;
        return 0;
    }

    function _isHeldLongEnough(address token) private view returns (bool) {
        // forge-lint: disable-next-line(block-timestamp)
        return block.timestamp >= uint256(heldSince[token]) + minHoldSeconds;
    }

    function _startExit(Stock storage stock, uint8 reason, uint256 value, uint256 held) private {
        address token = address(stock.token);
        if (reason == STOP_LOSS) emit StopLossHit(token, value, costBasis[token]);
        if (reason == TAKE_PROFIT) emit TakeProfitHit(token, value, costBasis[token]);

        uint256 amount = held;
        if (reason == SELL_SIGNAL) _noteSale(token, SELL_DUE);
        if (reason == FALL_SIGNAL) {
            _noteSale(token, FALL_DUE);
            amount = (held * fallSellBps) / BPS;
        }
        if (amount == held) {
            isSoldOut[token] = true;
            owed[token] = 0;
        }
        leaving[token] = amount;
        emit ExitStarted(token, reason, amount);
    }

    function _sellPiece(Stock storage stock) private {
        address token = address(stock.token);
        uint256 held = stock.token.balanceOf(address(this));
        uint256 amount = _min(leaving[token], held);
        uint256 piece = _piece(stock.token.balanceOf(address(stock.pool)));
        // A rest smaller than a piece goes with the last one
        if (piece != 0 && amount >= piece * 2) amount = piece;
        leaving[token] = amount == held ? 0 : leaving[token] - amount;

        uint160 sqrtPrice = _price(stock);
        uint256 floor =
            (VaultMath.usdcValue(amount, sqrtPrice, stock.usdcIsToken0) * (BPS - rules.maxSlippageBps)) / BPS;
        _sellChecked(stock, amount, floor);
    }

    function _exitAll() private {
        if (rules.portfolioStopBps == 0) revert ConditionNotMet();
        uint256 total = totalValue();
        uint256 high = highWatermark;
        if (high == 0 || total * BPS > high * (BPS - rules.portfolioStopBps)) revert ConditionNotMet();

        pausedUntil = block.timestamp + rules.pauseSeconds;
        for (uint256 i = 0; i < stockList.length; i++) {
            Stock storage stock = stocks[stockList[i]];
            owed[stockList[i]] = 0;
            uint256 held = stock.token.balanceOf(address(this));
            if (held == 0) continue;
            leaving[stockList[i]] = held;
            _sellPiece(stock);
        }
        // What is left, in cash and in stocks still being sold, is where the vault's high starts again
        highWatermark = totalValue();
        emit PortfolioStopHit(total, high, pausedUntil);
    }

    function _notePeak(Stock storage stock) private {
        address token = address(stock.token);
        uint256 price = VaultMath.usdcValue(stock.unit, _price(stock), stock.usdcIsToken0);
        if (price > peakPrice[token]) peakPrice[token] = price;
    }

    // ------------------------------------------------------------------------------------------------------------------------ views

    /// @notice What the vault is worth: its USDC plus its stocks at the pools' prices. Reverts if a pool's price is not to be trusted.
    function totalValue() public view returns (uint256 total) {
        total = usdc.balanceOf(address(this));
        for (uint256 i = 0; i < stockList.length; i++) {
            total += _stockValue(stocks[stockList[i]]);
        }
    }

    function stockValue(address token) external view returns (uint256) {
        return _stockValue(_listedView(token));
    }

    function stockCount() external view returns (uint256) {
        return stockList.length;
    }

    // ------------------------------------------------------------------------------------------------------------------------ internals

    function _listed(address token) private view returns (Stock storage stock) {
        stock = stocks[token];
        if (!stock.isListed) revert NotListed(token);
    }

    function _listedView(address token) private view returns (Stock storage stock) {
        stock = _listed(token);
    }

    /// @dev A buy takes from the amount the owner approved, or else needs the OK for exactly this trade
    function _useBuyApproval(address token, uint256 usdcIn) private {
        if (!rules.approvalRequired) return;
        if (approvedToBuy >= usdcIn) {
            approvedToBuy -= usdcIn;
            return;
        }
        _useApproval(0, token, usdcIn);
    }

    function _useApproval(uint8 side, address token, uint256 amount) private {
        if (!rules.approvalRequired) return;
        bytes32 id = tradeId(side, token, amount);
        if (approvals[id] == 0) revert NotApproved(id);
        approvals[id] -= 1;
    }

    /// @dev The pool's price, trusted only while it is close to its own recent average. A trade that moves the price a long way inside one
    /// transaction (to make a rule pass) is a trade this refuses.
    function _price(Stock storage stock) private view returns (uint160 sqrtPriceX96) {
        int24 tick;
        (sqrtPriceX96, tick,,,,) = stock.pool.slot0();

        uint32[] memory ago = new uint32[](2);
        ago[0] = TWAP_WINDOW;
        ago[1] = 0;
        (int56[] memory cumulatives,) = stock.pool.observe(ago);

        int24 average = VaultMath.averageTick(cumulatives[0], cumulatives[1], TWAP_WINDOW);
        if (VaultMath.distance(tick, average) > MAX_TICK_GAP) revert PriceOutOfLine(address(stock.token));
    }

    function _stockValue(Stock storage stock) private view returns (uint256) {
        uint256 held = stock.token.balanceOf(address(this));
        if (held == 0) return 0;
        return VaultMath.usdcValue(held, _price(stock), stock.usdcIsToken0);
    }

    /// @dev How much USDC a pool holds, both sides counted: the stock side at the pool's price
    function _depth(Stock storage stock, uint160 sqrtPrice) private view returns (uint256) {
        uint256 usdcSide = usdc.balanceOf(address(stock.pool));
        uint256 stockSide = stock.token.balanceOf(address(stock.pool));
        return usdcSide + VaultMath.usdcValue(stockSide, sqrtPrice, stock.usdcIsToken0);
    }

    function _checkDepthAndSize(Stock storage stock, uint256 usdcIn, uint160 sqrtPrice) private view {
        uint256 depth = _depth(stock, sqrtPrice);
        if (depth < rules.minPoolDepth) revert PoolTooShallow(depth, rules.minPoolDepth);
        uint256 most = (depth * MAX_TRADE_OF_DEPTH_BPS) / BPS;
        if (usdcIn > most) revert TradeTooLarge(usdcIn, most);
    }

    function _checkSlippage(uint256 minOut, uint256 expected) private view {
        uint256 floor = (expected * (BPS - rules.maxSlippageBps)) / BPS;
        if (minOut < floor) revert SlippageTooLoose(minOut, floor);
    }

    function _sellChecked(Stock storage stock, uint256 amount, uint256 minOut) private {
        address token = address(stock.token);
        uint256 held = stock.token.balanceOf(address(this));
        if (amount == 0 || held == 0) revert NothingToSell();

        uint160 sqrtPrice = _price(stock);
        _checkSlippage(minOut, VaultMath.usdcValue(amount, sqrtPrice, stock.usdcIsToken0));

        uint256 costLeaving = (costBasis[token] * _min(amount, held)) / held;
        uint256 received = _swap(stock, token, address(usdc), amount, minOut);
        costBasis[token] -= costLeaving;
        emit Sold(token, amount, received);
    }

    function _swap(Stock storage stock, address tokenIn, address tokenOut, uint256 amountIn, uint256 minOut)
        private
        returns (uint256)
    {
        IERC20Minimal(tokenIn).safeApprove(address(stock.router), amountIn);
        uint256 out = stock.router
            .exactInputSingle(
                ISlipstreamRouter.ExactInputSingleParams({
                    tokenIn: tokenIn,
                    tokenOut: tokenOut,
                    tickSpacing: stock.tickSpacing,
                    recipient: address(this),
                    deadline: block.timestamp,
                    amountIn: amountIn,
                    amountOutMinimum: minOut,
                    sqrtPriceLimitX96: 0
                })
            );
        IERC20Minimal(tokenIn).safeApprove(address(stock.router), 0);
        return out;
    }

    function _min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }

    function _max(uint256 a, uint256 b) private pure returns (uint256) {
        return a > b ? a : b;
    }
}
