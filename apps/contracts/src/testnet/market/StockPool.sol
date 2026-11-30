// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {IERC20Minimal} from "../../interfaces/IERC20Minimal.sol";
import {SafeToken} from "../../libraries/SafeToken.sol";
import {AmmMath} from "./AmmMath.sol";
import {StockPoolFactory} from "./StockPoolFactory.sol";

/// @notice A pool of one test stock against USDC, with a price of its own. It holds real tokens, its price is what it holds of each (so every trade moves
/// it), and it answers like an Aerodrome Slipstream pool (`slot0`, `liquidity`, `observe`, `token0`, `token1`, `factory`, `tickSpacing`), so the vault and
/// the rule modules read it unchanged. It is a constant-product pool, which is what a Uniswap v3 position over every price is: its depth `liquidity` is
/// the square root of the product of its reserves.
/// @dev Funds are put in by sending tokens to the pool and calling `sync`; there are no shares, because the owner funds the pools and nobody takes
/// liquidity out. Only the factory's router takes tokens out, through `pay`. The oracle keeps a running total of the tick, as Uniswap's does, but only
/// the last two ticks: a window reaching further back is read as if the earlier tick had held all along.
contract StockPool {
    event Swap(
        address indexed sender,
        address indexed recipient,
        int256 amount0,
        int256 amount1,
        uint160 sqrtPriceX96,
        uint128 liquidity,
        int24 tick
    );

    error RouterOnly();
    error Reentered();
    error NotOpen();

    using SafeToken for IERC20Minimal;

    StockPoolFactory public immutable factory;
    address public immutable token0;
    address public immutable token1;
    int24 public immutable tickSpacing;
    /// @notice What the pool keeps of each swap, in basis points; it stays in the reserves, so the pool grows deeper
    uint16 public immutable feeBps;

    int56 private tickCumulative;
    int24 private lastTick;
    int24 private previousTick;
    uint32 private lastTime;
    bool private locked;
    // True from the moment the router opens a trade until the pool has paid it out: the reserves are then in the middle of one
    bool private isTrading;

    // The pool pays out through a token, which can call back, while the oracle is still to be written: nothing that writes it may be entered then
    modifier nonReentrant() {
        if (locked) revert Reentered();
        locked = true;
        _;
        locked = false;
    }

    constructor(address token0_, address token1_, int24 tickSpacing_, uint16 feeBps_) {
        factory = StockPoolFactory(msg.sender);
        token0 = token0_;
        token1 = token1_;
        tickSpacing = tickSpacing_;
        feeBps = feeBps_;
    }

    /// @notice What the pool holds of each token: its price and its depth. Refused while a trade is part way, when the input is in and the output is not
    /// yet out: a price read then is one no trade could have been made at, and a vault or a rule module must not take it.
    function reserves() public view returns (uint256 reserve0, uint256 reserve1) {
        if (isTrading) revert Reentered();
        reserve0 = IERC20Minimal(token0).balanceOf(address(this));
        reserve1 = IERC20Minimal(token1).balanceOf(address(this));
    }

    function slot0() public view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, bool) {
        (uint256 reserve0, uint256 reserve1) = reserves();
        sqrtPriceX96 = AmmMath.sqrtPriceX96(reserve0, reserve1);
        return (sqrtPriceX96, AmmMath.tickAt(sqrtPriceX96), 0, 100, 100, true);
    }

    /// @notice The depth of the pool: the square root of what it holds of one token times what it holds of the other
    function liquidity() public view returns (uint128 depth) {
        (uint256 reserve0, uint256 reserve1) = reserves();
        // A pool's depth is far below 2^128
        // forge-lint: disable-next-line(unsafe-typecast)
        depth = uint128(AmmMath.sqrt(reserve0 * reserve1));
    }

    /// @notice Writes the tick the pool is at into the oracle. The router calls it before every trade, and the owner after putting funds in.
    function sync() public nonReentrant {
        (, int24 tick,,,,) = slot0();
        _record(tick);
    }

    function observe(uint32[] calldata secondsAgos)
        external
        view
        returns (int56[] memory tickCumulatives, uint160[] memory secondsPerLiquidityCumulativeX128s)
    {
        tickCumulatives = new int56[](secondsAgos.length);
        secondsPerLiquidityCumulativeX128s = new uint160[](secondsAgos.length);
        (, int24 tickNow,,,,) = slot0();

        for (uint256 i; i < secondsAgos.length; ++i) {
            // forge-lint: disable-next-line(block-timestamp)
            int256 at = int256(block.timestamp) - int256(uint256(secondsAgos[i]));
            tickCumulatives[i] = _cumulativeAt(at, tickNow);
        }
    }

    /// @notice Opened by the router just before it takes a trade's input, so that nothing can write the oracle or read a price from the middle of it. It
    /// is closed by `pay`, in the same transaction; a trade that fails undoes it with the rest.
    function open() external {
        if (msg.sender != factory.router()) revert RouterOnly();
        if (locked || isTrading) revert Reentered();
        isTrading = true;
    }

    /// @notice Pays a swap's output out of the reserves and says the swap happened. Only the factory's router calls it, after it has put the input in.
    function pay(address token, address to, uint256 amountOut, address payer, uint256 amountIn) external nonReentrant {
        if (msg.sender != factory.router()) revert RouterOnly();
        if (!isTrading) revert NotOpen();
        IERC20Minimal(token).safeTransfer(to, amountOut);
        // The trade is whole now, the input in and the output out, so the pool can be read again, and its price written
        isTrading = false;

        (uint160 root, int24 tick,,,,) = slot0();
        _setTick(tick);
        // Uniswap's signs: positive is what the pool was paid, negative what it paid out
        // forge-lint: disable-next-line(unsafe-typecast)
        (int256 paid, int256 sent) = (int256(amountIn), -int256(amountOut));
        (int256 amount0, int256 amount1) = token == token1 ? (paid, sent) : (sent, paid);
        emit Swap(payer, to, amount0, amount1, root, liquidity(), tick);
    }

    /// @dev Adds the time since the last record at the tick that held then, and starts the next stretch at the tick now
    function _record(int24 tickNow) private {
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 now32 = uint32(block.timestamp);
        if (lastTime == 0) {
            lastTick = tickNow;
            previousTick = tickNow;
            lastTime = now32;
            return;
        }
        tickCumulative += int56(lastTick) * int56(uint56(now32 - lastTime));
        lastTime = now32;
        _setTick(tickNow);
    }

    function _setTick(int24 tickNow) private {
        if (tickNow == lastTick) return;
        previousTick = lastTick;
        lastTick = tickNow;
    }

    /// @dev The running total of the tick at a moment: the tick held from the last record on, and before it the one before
    function _cumulativeAt(int256 at, int24 tickNow) private view returns (int56) {
        // A pool nobody has synced has no history: its tick now is taken to have held all along
        if (lastTime == 0) return int56(tickNow) * int56(at);
        int256 sinceLast = at - int256(uint256(lastTime));
        // forge-lint: disable-next-line(unsafe-typecast)
        if (sinceLast >= 0) return tickCumulative + int56(lastTick) * int56(sinceLast);
        // forge-lint: disable-next-line(unsafe-typecast)
        return tickCumulative + int56(previousTick) * int56(sinceLast);
    }
}
