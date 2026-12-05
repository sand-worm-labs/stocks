import { tidyDraft } from "@/features/baskets/basket-draft";
import { basketSchema } from "@/features/baskets/basket.schema";
import { resolveStocks } from "@/features/baskets/basket-stocks";
import { viewOf } from "@/features/baskets/basket-view";
import type { Basket } from "@/features/baskets/entities/basket.entity";

const MARKET = [
  { symbol: "NVDAc", name: "NVIDIA", liquidity: 300 },
  { symbol: "AAPLc", name: "Apple", liquidity: 100 },
  // Listed with no pool, so not yet to be bought
  { symbol: "PFEc", name: "Pfizer" },
];

const basket = (over: Partial<Basket>): Basket => ({
  id: "b1",
  ownerId: "o1",
  name: "Chips",
  symbol: "CHIP",
  visibility: "private",
  weighting: "equal",
  stocks: [{ symbol: "NVDAc" }, { symbol: "AAPLc" }],
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
});

describe("the stocks of a basket", () => {
  it("takes a token or a ticker, in any case, and keeps the token", () => {
    const asked = [{ symbol: "nvda" }, { symbol: "aaplc" }];
    expect(resolveStocks(asked, MARKET, "equal")).toEqual([
      { symbol: "NVDAc" },
      { symbol: "AAPLc" },
    ]);
  });

  it("refuses what can't be bought, naming it", () => {
    const asked = [{ symbol: "NVDA" }, { symbol: "PFE" }, { symbol: "ZZZ" }];
    expect(() => resolveStocks(asked, MARKET, "equal")).toThrow(
      "These can't be bought on Base: PFE, ZZZ"
    );
  });

  it("refuses a stock listed twice under two names", () => {
    const asked = [{ symbol: "NVDA" }, { symbol: "NVDAc" }];
    expect(() => resolveStocks(asked, MARKET, "equal")).toThrow("Listed twice");
  });

  it("needs a weight for each stock only when the weights are the person's", () => {
    const asked = [{ symbol: "NVDA", weight: 3 }, { symbol: "AAPL" }];
    expect(() => resolveStocks(asked, MARKET, "custom")).toThrow(
      "Missing: AAPL"
    );
    expect(resolveStocks(asked, MARKET, "equal")[0]).toEqual({
      symbol: "NVDAc",
    });
  });

  it("says the list is down rather than that every stock is wrong", () => {
    expect(() => resolveStocks([{ symbol: "NVDA" }], [], "equal")).toThrow(
      "isn't available"
    );
  });

  it("takes 500 stocks and no more", () => {
    const of = (count: number) => ({
      name: "Big",
      symbol: "big",
      visibility: "public",
      weighting: "equal",
      stocks: Array.from({ length: count }, (_, i) => ({ symbol: `S${i}` })),
    });
    expect(basketSchema.parse(of(500)).symbol).toBe("BIG");
    expect(basketSchema.safeParse(of(501)).success).toBe(false);
  });
});

describe("each stock's share of a basket", () => {
  const shares = (over: Partial<Basket>) =>
    viewOf(basket(over), MARKET).stocks.map(({ share }) => share);

  it("is even, by liquidity, or by the person's numbers", () => {
    expect(shares({ weighting: "equal" })).toEqual([0.5, 0.5]);
    expect(shares({ weighting: "liquidity" })).toEqual([0.75, 0.25]);
    const stocks = [
      { symbol: "NVDAc", weight: 1 },
      { symbol: "AAPLc", weight: 4 },
    ];
    expect(shares({ weighting: "custom", stocks })).toEqual([0.2, 0.8]);
  });
});

describe("what the agent chose", () => {
  it("is held to stocks on offer and a name and symbol that can be saved", () => {
    const draft = tidyDraft(
      {
        name: "  ",
        symbol: "ai chips!",
        weighting: "equal",
        symbols: ["NVDAc", "NVDAc", "MADEUPc"],
        note: "Chips",
      },
      MARKET
    );
    expect(draft).toMatchObject({
      name: "New basket",
      symbol: "AICHIPS",
      symbols: ["NVDAc"],
    });
  });
});
