// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {IERC20Minimal} from "../../interfaces/IERC20Minimal.sol";
import {ISlipstreamRouter} from "../../interfaces/ISlipstreamRouter.sol";
import {SafeToken} from "../../libraries/SafeToken.sol";

/// @notice Buys or sells several test stocks in one transaction, for the person who sends it: what they pay is taken from them, and what comes of it
/// goes straight back to them. It holds nothing between calls and has no owner. `ref` is what the app calls the strategy the trade belongs to, so a
/// trade can be found and checked from its events alone.
/// @dev Anyone may leave it an allowance, because it only ever takes from `msg.sender`.
contract StockBasket {
    using SafeToken for IERC20Minimal;

    struct Leg {
        address stock;
        // USDC for a buy, the stock for a sale
        uint256 amountIn;
        uint256 minOut;
    }

    event Bought(address indexed trader, bytes32 indexed ref, address indexed stock, uint256 usdcIn, uint256 stockOut);
    event Sold(address indexed trader, bytes32 indexed ref, address indexed stock, uint256 stockIn, uint256 usdcOut);

    error NothingToTrade();

    IERC20Minimal public immutable usdc;
    ISlipstreamRouter public immutable router;
    int24 public immutable tickSpacing;

    constructor(IERC20Minimal usdc_, ISlipstreamRouter router_, int24 tickSpacing_) {
        usdc = usdc_;
        router = router_;
        tickSpacing = tickSpacing_;
    }

    /// @notice Buys each stock with its share of the sender's USDC. All of them, or none.
    function buy(bytes32 ref, Leg[] calldata legs, uint256 deadline) external {
        if (legs.length == 0) revert NothingToTrade();
        for (uint256 i; i < legs.length; ++i) {
            Leg calldata leg = legs[i];
            uint256 received = _swap(usdc, IERC20Minimal(leg.stock), leg, deadline);
            emit Bought(msg.sender, ref, leg.stock, leg.amountIn, received);
        }
    }

    /// @notice Sells each of the sender's stocks for USDC. All of them, or none.
    function sell(bytes32 ref, Leg[] calldata legs, uint256 deadline) external {
        if (legs.length == 0) revert NothingToTrade();
        for (uint256 i; i < legs.length; ++i) {
            Leg calldata leg = legs[i];
            uint256 received = _swap(IERC20Minimal(leg.stock), usdc, leg, deadline);
            emit Sold(msg.sender, ref, leg.stock, leg.amountIn, received);
        }
    }

    function _swap(IERC20Minimal tokenIn, IERC20Minimal tokenOut, Leg calldata leg, uint256 deadline)
        private
        returns (uint256)
    {
        tokenIn.safeTransferFrom(msg.sender, address(this), leg.amountIn);
        // Exactly what this swap takes, so no allowance to the router is left over
        tokenIn.safeApprove(address(router), leg.amountIn);
        return router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams({
                tokenIn: address(tokenIn),
                tokenOut: address(tokenOut),
                tickSpacing: tickSpacing,
                recipient: msg.sender,
                deadline: deadline,
                amountIn: leg.amountIn,
                amountOutMinimum: leg.minOut,
                sqrtPriceLimitX96: 0
            })
        );
    }
}
