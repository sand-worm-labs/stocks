import { describe, expect, it } from "vitest";

import { pickStocks, type BasketPicks } from "../../src/lib/basket-picks";
import type { MarketStock } from "../../src/lib/market";

const stock = (
  symbol: string,
  sector: string,
  liquidity: number
): MarketStock => ({
  symbol,
  name: symbol,
  sector,
  liquidity,
  isBuyable: true,
  categories: sector === "Technology" ? ["AI"] : [],
});

const MARKET = [
  stock("NVDAc", "Technology", 300),
  stock("MSFTc", "Technology", 100),
  stock("JPMc", "Financials", 200),
  stock("XOMc", "Energy", 50),
];

const picks = (over: Partial<BasketPicks>): BasketPicks => ({
  isEveryStock: false,
  groups: [],
  symbols: [],
  without: [],
  keepCurrent: false,
  ...over,
});

const chosen = (over: Partial<BasketPicks>, current: string[] = []) =>
  pickStocks(MARKET, picks(over), current).symbols;

describe("the stocks a basket gets from what the model chose", () => {
  it("takes groups and single stocks, by token or ticker, once each", () => {
    expect(chosen({ groups: ["ai"], symbols: ["nvda", "XOMc"] })).toEqual([
      "NVDAc",
      "MSFTc",
      "XOMc",
    ]);
  });

  it("leaves out what was ruled out", () => {
    expect(chosen({ isEveryStock: true, without: ["Technology"] })).toEqual([
      "JPMc",
      "XOMc",
    ]);
  });

  it("keeps the most liquid when a count is asked for", () => {
    expect(chosen({ isEveryStock: true, mostLiquid: 2 })).toEqual([
      "NVDAc",
      "JPMc",
    ]);
  });

  it("keeps what the basket holds only when changing it", () => {
    expect(chosen({ symbols: ["JPM"] }, ["XOMc"])).toEqual(["JPMc"]);
    expect(chosen({ symbols: ["JPM"], keepCurrent: true }, ["XOMc"])).toEqual([
      "JPMc",
      "XOMc",
    ]);
  });

  it("never gives more than 500, and says it cut", () => {
    const many = Array.from({ length: 600 }, (_, i) =>
      stock(`S${i}c`, "Energy", i)
    );
    const { symbols, wasCapped } = pickStocks(
      many,
      picks({ isEveryStock: true })
    );
    expect(symbols).toHaveLength(500);
    expect(symbols[0]).toBe("S599c");
    expect(wasCapped).toBe(true);
  });
});
