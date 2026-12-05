import { describe, expect, it } from "vitest";

import {
  exit,
  leastStock,
  nextBuy,
  owe,
  withinCash,
  type FundState,
} from "../../../src/features/invest/fund-cash.js";

const A = "0x000000000000000000000000000000000000000a";
const B = "0x000000000000000000000000000000000000000b";
const fresh: FundState = { fromBlock: 0n, owed: {}, exited: [] };

describe("what a fund still has to buy", () => {
  it("spreads new money equally and adds to what is already owed", () => {
    const once = owe(fresh, 10_000_000n, [A, B]);
    expect(once.owed).toEqual({ [A]: 5_000_000n, [B]: 5_000_000n });
    expect(owe(once, 2_000_000n, [A, B]).owed[A]).toBe(6_000_000n);
  });

  it("never buys back a stock a stop sold, and leaves its part as cash", () => {
    const sold = exit(owe(fresh, 10_000_000n, [A, B]), A);
    expect(owe(sold, 10_000_000n, [A, B]).owed).toEqual({ [B]: 10_000_000n });
  });
});

describe("money taken out before it was bought", () => {
  it("is no longer owed, and what is left is shared as before", () => {
    const owed = owe(fresh, 10_000_000n, [A, B]);
    expect(withinCash(owed, 4_000_000n).owed).toEqual({
      [A]: 2_000_000n,
      [B]: 2_000_000n,
    });
    expect(withinCash(owed, 20_000_000n)).toBe(owed);
  });
});

describe("the least a buy may bring", () => {
  // A price of 4 stock units for each USDC unit, whichever token comes first
  const two = 2n * 2n ** 96n;
  const half = 2n ** 96n / 2n;

  it("is the pool's price less the slippage", () => {
    expect(leastStock(100n, two, true, 0)).toBe(400n);
    expect(leastStock(100n, half, false, 0)).toBe(400n);
    expect(leastStock(100n, two, true, 100)).toBe(396n);
  });
});

describe("how much to buy at once", () => {
  // The pool that refused a $200 buy: about $7,930 of USDC, bought with a fund's 1% slippage
  const poolUsdc = 7_929_609_780n;

  it("buys a small amount whole", () => {
    expect(nextBuy(30_000_000n, poolUsdc, 100)).toBe(30_000_000n);
  });

  it("buys a large amount in pieces the pool can take", () => {
    const piece = nextBuy(200_000_000n, poolUsdc, 100);
    expect(piece).toBe(40_048_534n);

    // What StockRouter pays for it, against the price before: its 0.05% fee and the move the buy makes itself
    const afterFee = (piece * 9_995n) / 10_000n;
    const stockReserve = 1_000_000_000_000n;
    const got = (stockReserve * afterFee) / (poolUsdc + afterFee);
    const atPrice = (stockReserve * piece) / poolUsdc;
    expect(got).toBeGreaterThanOrEqual((atPrice * 9_900n) / 10_000n);
  });

  it("takes a rest too small to trade along with the last piece", () => {
    expect(nextBuy(40_500_000n, poolUsdc, 100)).toBe(40_500_000n);
  });

  it("asks for less than a trade when the pool is too thin for one", () => {
    expect(nextBuy(200_000_000n, 100_000_000n, 100)).toBeLessThan(1_000_000n);
  });
});
