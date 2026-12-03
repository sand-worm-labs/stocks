// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {ISlipstreamRouter} from "../../interfaces/ISlipstreamRouter.sol";
import {IERC20Minimal} from "../../interfaces/IERC20Minimal.sol";
import {SafeToken} from "../../libraries/SafeToken.sol";
import {AmmMath} from "./AmmMath.sol";
import {StockPool} from "./StockPool.sol";
import {StockPoolFactory} from "./StockPoolFactory.sol";

/// @notice Swaps in the stock pools, shaped like Slipstream's `SwapRouter.exactInputSingle`. A swap is priced by the pool's reserves (the constant
/// product): what goes in, less the fee, buys what the reserves give for it, so the price moves with the size of the trade against the depth.
/// @dev `sqrtPriceLimitX96` is a limit the trade may not pass, and a trade that would pass it fails, where Uniswap's stops at the limit.
contract StockRouter is ISlipstreamRouter {
    error NoPool();
    error TooLate();
    error TooLittleReceived(uint256 got, uint256 wanted);
    error PriceLimit();
    error NothingToBuy();
    error Reentered();

    using SafeToken for IERC20Minimal;

    StockPoolFactory public immutable stockFactory;
    bool private locked;

    // A token can call back into whatever calls it, and a trade reads the pool and then changes it, so a trade may not start inside another
    modifier nonReentrant() {
        if (locked) revert Reentered();
        locked = true;
        _;
        locked = false;
    }

    constructor(StockPoolFactory factory_) {
        stockFactory = factory_;
    }

    function factory() external view returns (address) {
        return address(stockFactory);
    }

    function exactInputSingle(ExactInputSingleParams calldata params)
        external
        payable
        nonReentrant
        returns (uint256 amountOut)
    {
        // forge-lint: disable-next-line(block-timestamp)
        if (params.deadline != 0 && block.timestamp > params.deadline) revert TooLate();
        StockPool pool = StockPool(stockFactory.getPool(params.tokenIn, params.tokenOut, params.tickSpacing));
        if (address(pool) == address(0)) revert NoPool();

        // The oracle takes the tick as it was before this trade
        pool.sync();
        bool isToken0In = pool.token0() == params.tokenIn;
        (uint256 reserve0, uint256 reserve1) = pool.reserves();
        (uint256 reserveIn, uint256 reserveOut) = isToken0In ? (reserve0, reserve1) : (reserve1, reserve0);

        uint256 afterFee = (params.amountIn * (10_000 - pool.feeBps())) / 10_000;
        amountOut = (reserveOut * afterFee) / (reserveIn + afterFee);
        if (amountOut == 0) revert NothingToBuy();
        if (amountOut < params.amountOutMinimum) revert TooLittleReceived(amountOut, params.amountOutMinimum);

        if (params.sqrtPriceLimitX96 != 0) {
            // The whole input stays in the reserves, the fee with it
            uint256 newReserveIn = reserveIn + params.amountIn;
            uint256 newReserveOut = reserveOut - amountOut;
            uint160 newRoot = isToken0In
                ? AmmMath.sqrtPriceX96(newReserveIn, newReserveOut)
                : AmmMath.sqrtPriceX96(newReserveOut, newReserveIn);
            bool isPast = isToken0In ? newRoot < params.sqrtPriceLimitX96 : newRoot > params.sqrtPriceLimitX96;
            if (isPast) revert PriceLimit();
        }

        // From here until it is paid out the pool is part way through a trade, and a token that calls back as it moves can neither write its oracle nor
        // have its price read
        pool.open();
        IERC20Minimal(params.tokenIn).safeTransferFrom(msg.sender, address(pool), params.amountIn);
        pool.pay(params.tokenOut, params.recipient, amountOut, msg.sender, params.amountIn);
    }
}
