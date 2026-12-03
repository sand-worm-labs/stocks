import { describe, expect, it } from "vitest";

import type { DesignEvent } from "../../../src/mastra/tools/design-events";
import type { MarketStock } from "../../../src/lib/market";
import {
  checkChosen,
  designTools,
  problemWith,
} from "../../../src/mastra/tools/design-tools";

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
const BASE = [
  stock("META", "Meta Platforms", {
    sector: "Communication Services",
    categories: ["Social media"],
  }),
  stock("RDDT", "Reddit", { categories: ["Social media"] }),
  stock("NVDA", "NVIDIA", { sector: "Technology" }),
];

const none = new Set<never>();

describe("what is wrong with a rule the model writes", () => {
  it("is nothing for a rule written right", () => {
    expect(problemWith({ type: "budget", amount: 500 }, none)).toBeUndefined();
    expect(
      problemWith({ type: "max-weight", limit: 0.25 }, none)
    ).toBeUndefined();
    expect(problemWith({ type: "approval" }, none)).toBeUndefined();
    expect(
      problemWith({ type: "take-profit", limit: 2 }, none)
    ).toBeUndefined();
  });

  it("is a missing amount or limit", () => {
    expect(problemWith({ type: "budget" }, none)).toMatch(/amount/);
    expect(problemWith({ type: "portfolio-stop" }, none)).toMatch(/limit/);
  });

  it("is a percent written as a whole number", () => {
    expect(problemWith({ type: "max-weight", limit: 20 }, none)).toMatch(
      /fraction/
    );
  });

  it("is a second rule of a kind", () => {
    expect(problemWith({ type: "approval" }, new Set(["approval"]))).toMatch(
      /already/
    );
  });
});

describe("the design tools", () => {
  const run = (market: () => Promise<MarketStock[]> = async () => BASE) => {
    const events: DesignEvent[] = [];
    const tools = designTools(event => events.push(event), market);
    // The tools are called as the framework calls them; the second argument is the framework's context, which these don't read
    const call = <Input>(
      tool: { execute?: (input: Input, context: never) => Promise<unknown> },
      input: Input
    ) => tool.execute?.(input, {} as never);
    return { events, tools, call };
  };

  it("pass each step on as it is taken", async () => {
    const { events, tools, call } = run();
    await call(tools.set_name, { name: " Food stocks " });
    await call(tools.add_rule, { type: "budget", amount: 500 });
    expect(events).toEqual([
      { type: "name", name: "Food stocks" },
      { type: "rule", rule: { type: "budget", amount: 500 } },
    ]);
  });

  it("pass on only what a rule's kind uses", async () => {
    const { events, tools, call } = run();
    await call(tools.add_rule, { type: "max-weight", limit: 0.25, amount: 9 });
    expect(events).toEqual([
      { type: "rule", rule: { type: "max-weight", limit: 0.25 } },
    ]);
  });

  it("tell the model why a rule wasn't added, and pass nothing on", async () => {
    const { events, tools, call } = run();
    await call(tools.add_rule, { type: "approval" });
    const answer = await call(tools.add_rule, { type: "approval" });
    expect(answer).toMatch(/Not added/);
    expect(events).toHaveLength(1);
  });
});

describe("choosing the stocks", () => {
  it("keeps the tickers on Base and names the ones that aren't", () => {
    expect(checkChosen(["meta", "XYZ", "META"], BASE)).toEqual({
      found: ["META"],
      notFound: ["XYZ"],
    });
    expect(checkChosen(["aaplc"], [stock("AAPLc", "Apple")])).toEqual({
      found: ["AAPLc"],
      notFound: [],
    });
  });
});

describe("the stock tools", () => {
  const run = (market: () => Promise<MarketStock[]> = async () => BASE) => {
    const events: DesignEvent[] = [];
    const tools = designTools(event => events.push(event), market);
    const call = <Input>(
      tool: { execute?: (input: Input, context: never) => Promise<unknown> },
      input: Input
    ) => tool.execute?.(input, {} as never);
    return { events, tools, call };
  };

  it("search Base and say what was searched for", async () => {
    const { events, tools, call } = run();
    const answer = await call(tools.search_stocks, { query: "social media" });
    expect(answer).toMatchObject({
      found: [{ symbol: "META" }, { symbol: "RDDT" }],
    });
    expect(events).toEqual([
      { type: "search", query: "social media", found: 2 },
    ]);
  });

  it("tell the model the groups on Base when a search finds nothing", async () => {
    const { tools, call } = run();
    const answer = await call(tools.search_stocks, { query: "shipping" });
    expect(answer).toMatchObject({
      found: [],
      groups: expect.arrayContaining(["Social media", "Technology"]),
    });
  });

  it("refuse a ticker that isn't on Base, and pass nothing on", async () => {
    const { events, tools, call } = run();
    const answer = await call(tools.choose_stocks, {
      symbols: ["META", "SNAP"],
      reason: "Social",
    });
    expect(answer).toMatch(/SNAP/);
    expect(events).toEqual([]);
  });

  it("pass the chosen stocks on", async () => {
    const { events, tools, call } = run();
    await call(tools.choose_stocks, {
      symbols: ["meta", "RDDT"],
      reason: " Social media companies ",
    });
    expect(events).toEqual([
      {
        type: "stocks",
        symbols: ["META", "RDDT"],
        reason: "Social media companies",
      },
    ]);
  });

  it("tell the model when Base can't be read, so it doesn't guess", async () => {
    const { events, tools, call } = run(async () => {
      throw new Error("down");
    });
    expect(await call(tools.search_stocks, { query: "social" })).toMatch(
      /couldn't be loaded/
    );
    expect(events).toEqual([]);
  });
});
