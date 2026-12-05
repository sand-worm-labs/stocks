import { describe, expect, it } from "vitest";

import {
  EMPTY_FORM,
  inputOf,
  readTickers,
  whatIsMissing,
  withAdded,
} from "@/lib/baskets/form";

const STOCKS = [
  { symbol: "NVDAc", name: "NVIDIA", liquidity: 2 },
  { symbol: "AAPLc", name: "Apple", liquidity: 1 },
];

const form = {
  ...EMPTY_FORM,
  name: "Chips",
  symbol: "CHIP",
  symbols: ["NVDAc", "AAPLc"],
};

describe("the basket builder", () => {
  it("reads pasted tickers in any shape and says which can't be bought", () => {
    expect(readTickers("nvda, AAPLc\nZZZ", STOCKS)).toEqual({
      found: ["NVDAc", "AAPLc"],
      unknown: ["ZZZ"],
    });
  });

  it("adds each stock once and stops at 500", () => {
    const many = Array.from({ length: 600 }, (_, i) => `S${i}c`);
    expect(withAdded(["S1c"], ["S1c", "S2c"])).toEqual(["S1c", "S2c"]);
    expect(withAdded([], many)).toHaveLength(500);
  });

  it("sends weights only for the person's own, counting an empty one as 1", () => {
    const own = {
      ...form,
      weighting: "custom" as const,
      weights: { NVDAc: "3" },
    };
    expect(inputOf(own).stocks).toEqual([
      { symbol: "NVDAc", weight: 3 },
      { symbol: "AAPLc", weight: 1 },
    ]);
    expect(inputOf(form).stocks[0]).toEqual({ symbol: "NVDAc" });
  });

  it("says what is missing before it can be saved", () => {
    expect(whatIsMissing(form)).toBeUndefined();
    expect(whatIsMissing(EMPTY_FORM)).toBe("Add at least one stock");
    expect(
      whatIsMissing({ ...form, weighting: "custom", weights: { NVDAc: "0" } })
    ).toBe("Every weight has to be above 0");
  });
});
