// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @notice The price math of a pool that keeps its price in its reserves: the square root of the price as Uniswap writes it, and the tick it is at.
/// @dev Written for this project, not copied from Uniswap's `TickMath`. A tick here is within one of Uniswap's for the same price, which is all the
/// vault's thresholds (hundreds of ticks) can tell apart.
library AmmMath {
    error NoReserves();

    /// @dev 1 / log2(1.0001) as a Q32 number: the number of ticks in one doubling of the price
    uint256 private constant TICKS_PER_DOUBLING_Q32 = 29_771_933_215_627;
    uint256 private constant Q96_BITS = 96;
    /// @dev Bits of the logarithm worked out after the point: 2^-32 of a doubling is a hundred-thousandth of a tick
    uint256 private constant LOG_BITS = 32;

    /// @notice The square root of the price (token1 per token0, in the smallest units) times 2^96, from what the pool holds of each token
    function sqrtPriceX96(uint256 reserve0, uint256 reserve1) internal pure returns (uint160) {
        if (reserve0 == 0 || reserve1 == 0) revert NoReserves();
        // The price as a Q128 number, whose square root is a Q64 number; two more factors of 2^16 make it the Q96 the pools use
        uint256 root = sqrt((reserve1 << 128) / reserve0);
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint160(root << 32);
    }

    /// @notice The tick a square-root price is at: the largest tick whose price is not above it, give or take one
    function tickAt(uint160 sqrtPrice) internal pure returns (int24) {
        // log2 of the price is twice log2 of its square root; the root is a Q96 number, so 96 comes off
        int256 logRoot = log2Q32(uint256(sqrtPrice)) - int256(Q96_BITS << LOG_BITS);
        int256 logPrice = 2 * logRoot;
        // forge-lint: disable-next-line(unsafe-typecast)
        return int24((logPrice * int256(TICKS_PER_DOUBLING_Q32)) >> 64);
    }

    /// @dev The binary logarithm of a whole number, as a Q32 fixed-point number, by squaring: each squaring of a value in [1, 2) tells one more bit
    function log2Q32(uint256 x) internal pure returns (int256 result) {
        uint256 top = mostSignificantBit(x);
        result = int256(top) << LOG_BITS;
        // x scaled into [1, 2) with 127 bits after the point
        uint256 y = top <= 127 ? x << (127 - top) : x >> (top - 127);
        for (uint256 i = 0; i < LOG_BITS; i++) {
            y = (y * y) >> 127;
            if (y >= (1 << 128)) {
                result += int256(1) << (LOG_BITS - 1 - i);
                y >>= 1;
            }
        }
    }

    function mostSignificantBit(uint256 x) internal pure returns (uint256 bit) {
        require(x != 0, "zero");
        for (uint256 shift = 128; shift > 0; shift >>= 1) {
            if (x >= (uint256(1) << shift)) {
                x >>= shift;
                bit += shift;
            }
        }
    }

    /// @dev The integer square root, rounded down (Babylonian method)
    function sqrt(uint256 x) internal pure returns (uint256 root) {
        if (x == 0) return 0;
        root = x;
        uint256 next = (x >> 1) + 1;
        while (next < root) {
            root = next;
            next = (x / next + next) >> 1;
        }
    }
}
