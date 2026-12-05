import { describe, expect, it } from "vitest";

import {
  exit,
  leastStock,
  owe,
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
