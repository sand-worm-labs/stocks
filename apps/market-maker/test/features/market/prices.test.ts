import { describe, expect, it } from "vitest";
import {
  createPriceFeed,
  testNameOf,
  testSymbolOf,
} from "../../../src/features/market/prices.js";

function fakeWorld(
  tokens: { symbol: string; name: string; multiplier?: number }[],
  shares: Record<string, number>
) {
  const asked: string[] = [];
  const send = (async (url: string) => {
    asked.push(url);
    if (url.includes("tokenized-stocks"))
      return { ok: true, json: async () => ({ tokens }) };

    const ticker = decodeURIComponent(
      url.split("/chart/")[1]?.split("?")[0] ?? ""
    );
    const price = shares[ticker];
    if (price === undefined) return { ok: false, json: async () => ({}) };
    return {
      ok: true,
      json: async () => ({
        chart: { result: [{ meta: { regularMarketPrice: price } }] },
      }),
    };
  }) as unknown as typeof fetch;
  return { send, asked };
}

describe("createPriceFeed", () => {
  it("prices each tokenized stock at what its share last sold for", async () => {
    const { send } = fakeWorld(
      [
        { symbol: "NVDAc", name: "NVIDIA Corporation" },
        { symbol: "RKTc", name: "Rocket Companies, Inc." },
      ],
      { NVDA: 150.5, RKT: 18.25 }
    );

    const prices = await createPriceFeed(send)();

    expect(prices).toEqual([
      { symbol: "NVDAc", name: "NVIDIA Corporation", priceUsd: 150.5 },
      { symbol: "RKTc", name: "Rocket Companies, Inc.", priceUsd: 18.25 },
    ]);
  });

  // Sandisk split 8 for 1: the share fell to about 89 while one token went on standing for what is now 8 of them
  it("prices a token that stands for several shares at all of them", async () => {
    const { send } = fakeWorld(
      [{ symbol: "SNDKc", name: "Sandisk Corporation", multiplier: 8 }],
      { SNDK: 89 }
    );
    const [only] = await createPriceFeed(send)();
    expect(only?.priceUsd).toBe(712);
  });

  it("leaves out a stock Yahoo has no price for", async () => {
    const { send } = fakeWorld(
      [
        { symbol: "AAAc", name: "Not Listed Yet" },
        { symbol: "NVDAc", name: "NVIDIA" },
      ],
      { NVDA: 150 }
    );
    const prices = await createPriceFeed(send)();
    expect(prices.map(({ symbol }) => symbol)).toEqual(["NVDAc"]);
  });

  it("names a class share with no dot, and asks Yahoo for it with a dash", async () => {
    const { send, asked } = fakeWorld(
      [{ symbol: "BRK.Bc", name: "Berkshire Hathaway Inc. Class B" }],
      { "BRK-B": 480 }
    );
    const [only] = await createPriceFeed(send)();
    expect(only?.symbol).toBe("BRKBc");
    expect(asked.some(url => url.includes("BRK-B"))).toBe(true);
  });

  it("asks again only after a while", async () => {
    const { send, asked } = fakeWorld([{ symbol: "NVDAc", name: "NVIDIA" }], {
      NVDA: 150,
    });
    let now = 0;
    const read = createPriceFeed(send, () => now);

    await read();
    await read();
    const afterTwo = asked.length;
    expect(afterTwo).toBe(2);

    now = 301_000;
    await read();
    expect(asked.length).toBe(3);
  });
});

describe("stock names", () => {
  it("calls a stock what the real token is, with only the letters and digits the faucet takes", () => {
    expect(testSymbolOf("NVDAc")).toBe("NVDAc");
    expect(testSymbolOf("BRK.Bc")).toBe("BRKBc");
    expect(testSymbolOf("Uc")).toBe("Uc");
  });

  it("names it what the real company is called, cut to what the faucet takes", () => {
    expect(testNameOf("NVIDIA Corporation", "NVDAc")).toBe(
      "NVIDIA Corporation"
    );
    expect(testNameOf(undefined, "NVDAc")).toBe("NVDAc");
    expect(testNameOf("  ", "NVDAc")).toBe("NVDAc");
    const long = testNameOf(
      "Taiwan Semiconductor Manufacturing Company Limited",
      "TSMc"
    );
    expect(Buffer.byteLength(long)).toBeLessThanOrEqual(48);
    expect(long.startsWith("Taiwan Semiconductor")).toBe(true);
  });
});
