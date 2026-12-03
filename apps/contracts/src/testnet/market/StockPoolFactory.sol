// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {StockPool} from "./StockPool.sol";

/// @notice Makes the stock pools and tells the router where they are, as Slipstream's pool factory does. Only its owner makes pools, and a pair of tokens
/// has one pool for each tick spacing.
contract StockPoolFactory {
    event PoolCreated(address indexed token0, address indexed token1, int24 indexed tickSpacing, address pool);
    event RouterChanged(address router);

    error OwnerOnly();
    error SameToken();
    error PoolExists(address pool);

    address public immutable owner;
    address public router;

    /// @notice A pool by its two tokens (either order) and its tick spacing, as the router asks for it
    mapping(address => mapping(address => mapping(int24 => address))) public getPool;
    address[] public pools;

    constructor() {
        owner = msg.sender;
    }

    function poolCount() external view returns (uint256) {
        return pools.length;
    }

    function setRouter(address router_) external {
        if (msg.sender != owner) revert OwnerOnly();
        router = router_;
        emit RouterChanged(router_);
    }

    /// @notice Makes the pool of two tokens, with the tokens in address order as Uniswap keeps them. It starts empty: put tokens in it, then call `sync`.
    function createPool(address tokenA, address tokenB, int24 tickSpacing, uint16 feeBps)
        external
        returns (address pool)
    {
        if (msg.sender != owner) revert OwnerOnly();
        if (tokenA == tokenB) revert SameToken();
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        if (getPool[token0][token1][tickSpacing] != address(0)) {
            revert PoolExists(getPool[token0][token1][tickSpacing]);
        }

        pool = address(new StockPool(token0, token1, tickSpacing, feeBps));
        getPool[token0][token1][tickSpacing] = pool;
        getPool[token1][token0][tickSpacing] = pool;
        pools.push(pool);
        emit PoolCreated(token0, token1, tickSpacing, pool);
    }
}
