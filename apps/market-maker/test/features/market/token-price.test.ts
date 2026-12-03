import { describe, expect, it } from "vitest";
import { choosePrice } from "../../../src/features/market/token-price.js";
import { createPriceFeed } from "../../../src/features/market/prices.js";

describe("which price a test pool is kept at", () => {
  it("is the real token's, when it really trades", () => {
    expect(
      choosePrice({ priceUsd: 235.8, liquidityUsd: 288_000 }, 235.9)
    ).toEqual({ priceUsd: 235.8 });
  });

  it("is worked out from the shares when the token hardly trades, or not at all", () => {
    expect(choosePrice({ priceUsd: 999, liquidityUsd: 500 }, 19.7)).toEqual({
      priceUsd: 19.7,
    });
    expect(choosePrice(undefined, 19.7)).toEqual({ priceUsd: 19.7 });
    expect(choosePrice(undefined, undefined)).toBeUndefined();
  });

  it("is neither when a real market and the shares disagree widely, as when a split is missed", () => {
    expect(
      choosePrice({ priceUsd: 707, liquidityUsd: 1_000_000 }, 88.4)
    ).toHaveProperty("doubt");
  });

  it("follows the real token through the whole feed", async () => {
    const send = (async (url: string) => {
      if (url.includes("tokenized-stocks"))
        return {
          ok: true,
          json: async () => ({
            tokens: [
              {
                symbol: "SNDKc",
                name: "Sandisk",
                multiplier: 8,
                contract_address: "0xAB",
              },
            ],
          }),
        };
      if (url.includes("dexscreener"))
        return {
          ok: true,
          json: async () => [
            {
              baseToken: { address: "0xab" },
              priceUsd: "707.23",
              liquidity: { usd: 1_119_031 },
            },
          ],
        };
      return {
        ok: true,
        json: async () => ({
          chart: { result: [{ meta: { regularMarketPrice: 88.4 } }] },
        }),
      };
    }) as unknown as typeof fetch;
    const [only] = await createPriceFeed(send)();
    expect(only?.priceUsd).toBe(707.23);
  });
});
