import { describe, expect, it } from "vitest";
import {
  splitIntoLegs,
  swapToPrice,
} from "../../../src/features/market/swap-to-price.js";

function trade(
  reserve0: bigint,
  reserve1: bigint,
  feeBps: number,
  isToken0In: boolean,
  amountIn: bigint
) {
  const [reserveIn, reserveOut] = isToken0In
    ? [reserve0, reserve1]
    : [reserve1, reserve0];
  const afterFee = (amountIn * BigInt(10_000 - feeBps)) / 10_000n;
  const out = (reserveOut * afterFee) / (reserveIn + afterFee);
  const [newIn, newOut] = [reserveIn + amountIn, reserveOut - out];
  return isToken0In
    ? { reserve0: newIn, reserve1: newOut }
    : { reserve0: newOut, reserve1: newIn };
}

const priceOf = ({
  reserve0,
  reserve1,
}: {
  reserve0: bigint;
  reserve1: bigint;
}) => Number(reserve1) / Number(reserve0);

describe("swapToPrice", () => {
  const stand = {
    reserve0: 5_000_000_000_000n,
    reserve1: 5_000_000_000_000n,
    feeBps: 5,
  };

  it("buys when the target is higher, and leaves the pool at the target", () => {
    const target = priceOf(stand) * 1.07;
    const swap = swapToPrice(stand, target);
    expect(swap?.isToken0In).toBe(false);
    const after = trade(
      stand.reserve0,
      stand.reserve1,
      stand.feeBps,
      false,
      swap?.amountIn ?? 0n
    );
    expect(priceOf(after) / target).toBeCloseTo(1, 6);
  });

  it("sells when the target is lower, and leaves the pool at the target", () => {
    const target = priceOf(stand) * 0.9;
    const swap = swapToPrice(stand, target);
    expect(swap?.isToken0In).toBe(true);
    const after = trade(
      stand.reserve0,
      stand.reserve1,
      stand.feeBps,
      true,
      swap?.amountIn ?? 0n
    );
    expect(priceOf(after) / target).toBeCloseTo(1, 6);
  });

  it("works for a pool whose tokens are not worth the same", () => {
    const lopsided = {
      reserve0: 2_000_000_000_000n,
      reserve1: 12_345_678n,
      feeBps: 30,
    };
    const target = priceOf(lopsided) * 1.25;
    const swap = swapToPrice(lopsided, target);
    const after = trade(
      lopsided.reserve0,
      lopsided.reserve1,
      lopsided.feeBps,
      swap?.isToken0In ?? false,
      swap?.amountIn ?? 0n
    );
    expect(priceOf(after) / target).toBeCloseTo(1, 5);
  });

  it("sets a limit just past the target, so rounding cannot fail the trade", () => {
    const target = priceOf(stand) * 1.07;
    const swap = swapToPrice(stand, target);
    const limitPrice = (Number(swap?.sqrtPriceLimitX96 ?? 0n) / 2 ** 96) ** 2;
    expect(limitPrice).toBeGreaterThan(target);
    expect(limitPrice / target).toBeLessThan(1.01);
  });

  it("does nothing for a pool already at its price, or with nothing in it", () => {
    expect(swapToPrice(stand, priceOf(stand))).toBeUndefined();
    expect(swapToPrice({ ...stand, reserve0: 0n }, 1)).toBeUndefined();
  });
});

describe("legsToward", () => {
  const sequence = (...values: number[]) => {
    let index = 0;
    return () => values[index++ % values.length] ?? 0;
  };

  it("is one leg, straight at the target, for one trade", () => {
    expect(splitIntoLegs(100, 150, 1)).toEqual([150]);
  });

  it("makes as many legs as there are trades, and ends exactly on the target", () => {
    const legs = splitIntoLegs(100, 160, 5, sequence(0.1, 0.9, 0.4, 0.7, 0.2));
    expect(legs).toHaveLength(5);
    expect(legs.at(-1)).toBe(160);
  });

  it("moves toward the target on every leg, whether the price is rising or falling", () => {
    const rising = splitIntoLegs(
      100,
      160,
      6,
      sequence(0.3, 0.8, 0.1, 0.6, 0.5, 0.9)
    );
    for (const [index, leg] of rising.entries())
      expect(leg).toBeGreaterThan(rising[index - 1] ?? 100);

    const falling = splitIntoLegs(
      100,
      40,
      6,
      sequence(0.3, 0.8, 0.1, 0.6, 0.5, 0.9)
    );
    for (const [index, leg] of falling.entries())
      expect(leg).toBeLessThan(falling[index - 1] ?? 100);
  });

  it("makes legs of different sizes when the numbers differ, and equal ones when they do not", () => {
    const uneven = splitIntoLegs(100, 200, 3, sequence(0.0, 0.9, 0.3));
    const first = Math.log((uneven[0] ?? 0) / 100);
    const second = Math.log((uneven[1] ?? 0) / (uneven[0] ?? 1));
    expect(first).not.toBeCloseTo(second, 3);

    const even = splitIntoLegs(100, 200, 4, sequence(0.5));
    const logs = even.map((leg, index) =>
      Math.log(leg / (even[index - 1] ?? 100))
    );
    for (const size of logs) expect(size).toBeCloseTo(Math.log(2) / 4, 9);
  });
});
