import {
  basketWorth,
  leastShares,
  partOfWorth,
  sharesOf,
} from "@/features/money/shares";

// 100 USDC and 1 stock: a price of 100
const pool = {
  usdcReserve: 100_000_000n,
  stockReserve: 100_000_000n,
  feeBps: 5,
};

describe("what a basket or fund holds", () => {
  it("counts the cash that isn't waiting, and each stock at its pool's price", () => {
    const held = [{ units: 50_000_000n, pool }];
    expect(basketWorth(30_000_000n, 10_000_000n, held)).toBe(70);
  });

  it("says nothing rather than leaving out a stock with no price", () => {
    expect(basketWorth(5_000_000n, 0n, [{ units: 1n }])).toBeUndefined();
    expect(basketWorth(5_000_000n, 0n, [{ units: 0n }])).toBe(5);
  });

  it("gives a holder their part of it", () => {
    expect(partOfWorth(25n, 100n, 80)).toBe(20);
    expect(partOfWorth(0n, 0n, 80)).toBeUndefined();
  });

  it("leaves with everything when asked for all of it", () => {
    expect(sharesOf(1_000_001n, 1)).toBe(1_000_001n);
    expect(sharesOf(1_000_000n, 0.5)).toBe(500_000n);
  });

  it("asks a fund for no fewer shares than 99% of what it is worth now", () => {
    expect(leastShares(100n, 0n, 0n, 9_900n)).toBe(99n);
    expect(leastShares(100n, 1_000n, 2_000n, 9_900n)).toBe(49n);
  });
});
