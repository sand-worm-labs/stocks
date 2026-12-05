import { findThemeStocks } from "@/features/market/matching/theme-search";
import type { Stock } from "@/features/market/types/market.types";

const stocks: Stock[] = [
  {
    symbol: "MCDc",
    name: "McDonald's Corporation",
    sector: "Consumer Cyclical",
    industry: "Restaurants",
    liquidity: 220_000,
  },
  {
    symbol: "KOc",
    name: "The Coca-Cola Company",
    sector: "Consumer Defensive",
    industry: "Beverages—Non-Alcoholic",
  },
  {
    symbol: "NVDAc",
    name: "NVIDIA Corporation",
    sector: "Technology",
    industry: "Semiconductors",
  },
];
const symbols = (theme: string) =>
  findThemeStocks(theme, { stocks, categories: [] }).map(
    ({ symbol }) => symbol
  );

describe("searching the stocks by a theme", () => {
  it("finds a restaurant when asked for food or fast food", () => {
    expect(symbols("food")).toEqual(["MCDc", "KOc"]);
    expect(symbols("Fast food")).toEqual(["MCDc"]);
    expect(symbols("fast-food")).toEqual(["MCDc"]);
  });

  it("finds a company by its ticker or name, written either way", () => {
    expect(symbols("MCD")).toEqual(["MCDc"]);
    expect(symbols("McDonald's")).toEqual(["MCDc"]);
  });

  it("looks for part of a word only when nothing else matches", () => {
    expect(symbols("McDon")).toEqual(["MCDc"]);
    expect(symbols("zzzz")).toEqual([]);
  });
});
