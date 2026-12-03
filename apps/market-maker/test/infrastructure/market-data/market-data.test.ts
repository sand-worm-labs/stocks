import { describe, expect, it } from "vitest";
import { cachedFor } from "../../../src/common/cached.js";
import {
  readTokenizedStocks,
  readSharePrices,
} from "../../../src/infrastructure/market-data/market-data.js";

describe("readTokenizedStocks", () => {
  it("reads every page of the list", async () => {
    const pages: Record<string, unknown> = {
      first: {
        tokens: [{ symbol: "AAPLc", name: "Apple Inc." }],
        next_page_token: "second",
      },
      second: { tokens: [{ symbol: "NVDAc", name: "NVIDIA Corporation" }] },
    };
    const send = (async (url: string) => {
      const token = new URL(url).searchParams.get("page_token") ?? "first";
      return { ok: true, json: async () => pages[token] };
    }) as unknown as typeof fetch;

    expect(await readTokenizedStocks(send)).toEqual([
      { symbol: "AAPLc", name: "Apple Inc." },
      { symbol: "NVDAc", name: "NVIDIA Corporation" },
    ]);
  });

  it("says so when Coinbase refuses", async () => {
    const send = (async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    })) as unknown as typeof fetch;
    await expect(readTokenizedStocks(send)).rejects.toThrow("503");
  });
});

describe("readSharePrices", () => {
  it("leaves out a ticker that Yahoo does not know, answers badly for, or prices at nothing", async () => {
    const answers: Record<string, unknown> = {
      GOOD: { chart: { result: [{ meta: { regularMarketPrice: 12.5 } }] } },
      ZERO: { chart: { result: [{ meta: { regularMarketPrice: 0 } }] } },
      ODD: { nothing: "like a chart" },
    };
    const send = (async (url: string) => {
      const ticker = url.split("/chart/")[1]?.split("?")[0] ?? "";
      return ticker in answers
        ? { ok: true, json: async () => answers[ticker] }
        : { ok: false, json: async () => ({}) };
    }) as unknown as typeof fetch;

    expect(
      await readSharePrices(["GOOD", "ZERO", "ODD", "MISSING"], send)
    ).toEqual({ GOOD: 12.5 });
  });

  it("asks about each ticker once", async () => {
    let asked = 0;
    const send = (async () => {
      asked++;
      return {
        ok: true,
        json: async () => ({
          chart: { result: [{ meta: { regularMarketPrice: 1 } }] },
        }),
      };
    }) as unknown as typeof fetch;

    await readSharePrices(["A", "A", "B"], send);
    expect(asked).toBe(2);
  });
});

describe("cachedFor", () => {
  it("answers from memory until the time is up, for each set of arguments", async () => {
    let calls = 0;
    let now = 0;
    const double = cachedFor(
      1000,
      async (n: number) => {
        calls++;
        return n * 2;
      },
      () => now
    );

    expect(await double(2)).toBe(4);
    expect(await double(2)).toBe(4);
    expect(await double(3)).toBe(6);
    expect(calls).toBe(2);

    now = 1500;
    expect(await double(2)).toBe(4);
    expect(calls).toBe(3);
  });

  it("does not remember a failure", async () => {
    let calls = 0;
    const flaky = cachedFor(1000, async () => {
      calls++;
      if (calls === 1) throw new Error("down");
      return "up";
    });

    await expect(flaky()).rejects.toThrow("down");
    expect(await flaky()).toBe("up");
  });
});
