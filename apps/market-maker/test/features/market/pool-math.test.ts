import { describe, expect, it } from "vitest";
import {
  getDepthUsd,
  seedAmounts,
} from "../../../src/features/market/pool-math.js";

const Q96 = 2n ** 96n;

describe("depthOf", () => {
  it("reads a stock that is token0 as quote per stock, and counts both sides of the quote", () => {
    const depth = getDepthUsd(
      { sqrtPriceX96: 2n * Q96, liquidity: 1_000_000n },
      { isStockToken0: true, stockDecimals: 6, quoteDecimals: 6 }
    );
    expect(depth?.priceInQuote).toBeCloseTo(4);
    expect(depth?.depthInQuote).toBeCloseTo(4);
  });

  it("reads a stock that is token1 from the other side", () => {
    const depth = getDepthUsd(
      { sqrtPriceX96: Q96 / 2n, liquidity: 1_000_000n },
      { isStockToken0: false, stockDecimals: 6, quoteDecimals: 6 }
    );
    expect(depth?.priceInQuote).toBeCloseTo(4);
    expect(depth?.depthInQuote).toBeCloseTo(4);
  });

  it("moves the decimal point when the two tokens count in different decimals", () => {
    const depth = getDepthUsd(
      { sqrtPriceX96: Q96, liquidity: 10n ** 12n },
      { isStockToken0: true, stockDecimals: 18, quoteDecimals: 6 }
    );
    expect(depth?.priceInQuote).toBeCloseTo(1e12);
  });

  it("says nothing of a pool that has no price yet", () => {
    expect(
      getDepthUsd(
        { sqrtPriceX96: 0n, liquidity: 5n },
        { isStockToken0: true, stockDecimals: 8, quoteDecimals: 6 }
      )
    ).toBeUndefined();
  });
});

describe("seedAmounts", () => {
  it("puts half the depth on each side, at the stock's price", () => {
    expect(seedAmounts(1_000_000, 150)).toEqual({
      usdc: 500_000_000_000n,
      stock: 333_333_333_333n,
    });
  });
});
