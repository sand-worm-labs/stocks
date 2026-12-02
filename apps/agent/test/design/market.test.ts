import { describe, expect, it } from "vitest";

import {
  readMarket,
  searchStocks,
  type MarketStock,
} from "../../src/design/market";

const stock = (
  symbol: string,
  name: string,
  more: Partial<MarketStock> = {}
): MarketStock => ({
  symbol,
  name,
  isBuyable: true,
  categories: [],
  ...more,
});

describe("searching the stocks on Base", () => {
  const stocks = [
    stock("PINS", "Pinterest", {
      description: "A visual social platform",
      liquidity: 10,
    }),
    stock("META", "Meta Platforms", {
      categories: ["Social media"],
      liquidity: 50,
    }),
    stock("RDDT", "Reddit", { categories: ["Social media"], liquidity: 20 }),
  ];

  it("puts a ticker or a name before a category, and a category before what a company does", () => {
    expect(searchStocks(stocks, "reddit").map(({ symbol }) => symbol)).toEqual([
      "RDDT",
    ]);
    expect(searchStocks(stocks, "social").map(({ symbol }) => symbol)).toEqual([
      "META",
      "RDDT",
      "PINS",
    ]);
  });

  it("finds nothing for words that aren't there", () => {
    expect(searchStocks(stocks, "shipping")).toEqual([]);
  });
});

describe("reading the stocks on Base", () => {
  it("keeps only the ones that can be bought, with their categories, asked as the person", async () => {
    const asked: string[] = [];
    const send = (async (url: string, init: RequestInit) => {
      asked.push(`${url} ${new Headers(init.headers).get("authorization")}`);
      const body = url.endsWith("/stocks")
        ? [
            { symbol: "META", name: "Meta", isBuyable: true },
            { symbol: "SNAP", name: "Snap", isBuyable: false },
          ]
        : {
            categories: [{ label: "Social media", symbols: ["META", "SNAP"] }],
          };
      return new Response(JSON.stringify(body));
    }) as typeof fetch;

    const market = await readMarket("http://api", "t", send);
    expect(market).toEqual([
      {
        symbol: "META",
        name: "Meta",
        isBuyable: true,
        categories: ["Social media"],
      },
    ]);
    expect(asked).toEqual([
      "http://api/markets/stocks Bearer t",
      "http://api/markets/summary Bearer t",
    ]);
  });
});
