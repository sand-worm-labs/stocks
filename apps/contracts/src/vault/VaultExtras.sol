// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {TradingCalendar} from "./TradingCalendar.sol";

/// @notice The rest of the strategy's rules a vault holds to, past the limits and stops in `StrategyVault.Rules`: sizes, dates, schedules, price
/// limits, and the rules that need price history the chain does not have.
/// @dev For those last ones (a condition on an average or an RSI, a fall from a 20-day high) the app works the answer out and sends it as a
/// signal through the owner's reactive contract: a stock, a code for what is asked, and yes or no. The vault enforces the answer; it cannot check
/// it. What a signal can do is bounded: open a buy of money already waiting, or start a sale the owner asked for at deployment, of the share the
/// owner fixed then.
abstract contract VaultExtras {
    using TradingCalendar for TradingCalendar.Schedule;

    /// @dev 0 turns a rule off. USDC amounts and prices have 6 decimals; a price is USDC for one whole token.
    struct MoreRules {
        uint256 maxPerBuy; // most one deposit may put in
        uint256 maxInvested; // most the stocks held may have cost
        uint16 trailingStopBps; // sell a stock that has fallen this far below its highest price since it was bought
        uint32 minHoldSeconds; // no profit-taking or signalled sale of a stock sooner than this after buying it
        uint64 sellAfter; // sell everything from this moment, and buy no more
        bool buyNeedsSignal; // a buy waits for the executor to say the buy conditions hold
        bool sellsOnSignal; // sell all of a stock the executor says has met the sell condition
        uint16 fallSellBps; // how much of a stock to sell when the executor says it has fallen as far as the rule says
        TradingCalendar.Schedule schedule; // buy only on these days
        uint256[] limitBuy; // per stock, in the order of the setups: the most to pay for one token. Empty for none.
        uint256[] limitSell; // per stock: sell once one token is worth this much
    }

    struct Signal {
        uint64 asOf; // when the app worked the answer out
        uint64 soldAt; // when this signal last started a sale
        bool isYes;
        bool hasSold; // the sale this yes asked for has been made, so it is not made again
    }

    /// @dev What a signal is about
    uint8 public constant BUY_OPEN = 1; // the buy conditions hold
    uint8 public constant SELL_DUE = 2; // the sell condition is met
    uint8 public constant FALL_DUE = 3; // the price has fallen as far as the rule says

    uint256 public constant SIGNAL_LIFE = 1 days;
    /// @dev How far ahead of this chain's clock the app's clock may be
    uint256 private constant MAX_SIGNAL_LEAD = 5 minutes;
    uint256 internal constant BPS = 10_000;

    uint256 public maxPerBuy;
    uint256 public maxInvested;
    uint16 public trailingStopBps;
    uint32 public minHoldSeconds;
    uint64 public sellAfter;
    bool public buyNeedsSignal;
    bool public sellsOnSignal;
    uint16 public fallSellBps;
    TradingCalendar.Schedule public schedule;

    mapping(address stock => uint256) public limitBuyOf;
    mapping(address stock => uint256) public limitSellOf;
    mapping(address stock => mapping(uint8 code => Signal)) public signalOf;

    event SignalPosted(address indexed stock, uint8 indexed code, int256 value, uint64 asOf);

    error ShareOutOfRange(uint256 bps);
    error LimitsDoNotMatchStocks();
    error OverMaxPerBuy(uint256 amount, uint256 most);
    error OverMaxInvested(uint256 invested, uint256 most);
    error NotATradingDay();
    error PastTheSellDate();
    error BuySignalMissing(address stock);
    error UnknownSignal(uint8 code);
    error NotYesOrNo(int256 value);
    error SignalFromTheFuture(uint64 asOf);
    error OverLimitPrice(uint256 paid, uint256 limit);

    function _setMoreRules(MoreRules memory more, address[] memory tokens) internal {
        if (more.trailingStopBps >= BPS) revert ShareOutOfRange(more.trailingStopBps);
        if (more.fallSellBps > BPS) revert ShareOutOfRange(more.fallSellBps);
        more.schedule.check();

        maxPerBuy = more.maxPerBuy;
        maxInvested = more.maxInvested;
        trailingStopBps = more.trailingStopBps;
        minHoldSeconds = more.minHoldSeconds;
        sellAfter = more.sellAfter;
        buyNeedsSignal = more.buyNeedsSignal;
        sellsOnSignal = more.sellsOnSignal;
        fallSellBps = more.fallSellBps;
        schedule = more.schedule;
        _setLimits(limitBuyOf, more.limitBuy, tokens);
        _setLimits(limitSellOf, more.limitSell, tokens);
    }

    function _setLimits(mapping(address => uint256) storage into, uint256[] memory limits, address[] memory tokens)
        private
    {
        if (limits.length == 0) return;
        if (limits.length != tokens.length) revert LimitsDoNotMatchStocks();
        for (uint256 i = 0; i < limits.length; i++) {
            into[tokens[i]] = limits[i];
        }
    }

    /// @dev `value` is 1 for yes and 0 for no
    function _recordSignal(address stock, uint8 code, int256 value, uint64 asOf) internal {
        if (code < BUY_OPEN || code > FALL_DUE) revert UnknownSignal(code);
        if (value != 0 && value != 1) revert NotYesOrNo(value);
        // forge-lint: disable-next-line(block-timestamp)
        if (asOf > block.timestamp + MAX_SIGNAL_LEAD) revert SignalFromTheFuture(asOf);

        Signal storage signal = signalOf[stock][code];
        // Callbacks may arrive out of order or twice: only a newer answer replaces the one held
        if (asOf <= signal.asOf) return;
        signal.asOf = asOf;
        signal.isYes = value == 1;
        // Only a signal that went off can ask for another sale
        if (value == 0) signal.hasSold = false;
        emit SignalPosted(stock, code, value, asOf);
    }

    /// @dev An answer counts for `SIGNAL_LIFE` from when it was worked out, not from when it arrived
    function _isOn(address stock, uint8 code) internal view returns (bool) {
        Signal storage signal = signalOf[stock][code];
        // forge-lint: disable-next-line(block-timestamp)
        return signal.isYes && block.timestamp <= signal.asOf + SIGNAL_LIFE;
    }

    /// @dev At most one sale a day too, so an answer going back and forth can't sell again and again
    function _isSaleDue(address stock, uint8 code) internal view returns (bool) {
        Signal storage signal = signalOf[stock][code];
        if (signal.hasSold || !_isOn(stock, code)) return false;
        // forge-lint: disable-next-line(block-timestamp)
        return block.timestamp >= signal.soldAt + SIGNAL_LIFE;
    }

    function _noteSale(address stock, uint8 code) internal {
        Signal storage signal = signalOf[stock][code];
        signal.hasSold = true;
        signal.soldAt = uint64(block.timestamp);
    }

    /// @notice Whether the date rules allow a buy now: the schedule's day, and before the sell date
    function isBuyingDay() public view returns (bool) {
        if (sellAfter != 0 && block.timestamp >= sellAfter) return false;
        return schedule.isTradingDay(block.timestamp);
    }

    /// @dev Refuses a buy the date and signal rules do not allow
    function _checkMayBuy(address stock) internal view {
        // forge-lint: disable-next-line(block-timestamp)
        if (sellAfter != 0 && block.timestamp >= sellAfter) revert PastTheSellDate();
        if (!schedule.isTradingDay(block.timestamp)) revert NotATradingDay();
        if (buyNeedsSignal && !_isOn(stock, BUY_OPEN)) revert BuySignalMissing(stock);
    }
}
