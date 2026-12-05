import { describe, expect, it } from "vitest";

import type { DesignEvent } from "../../../src/mastra/tools/design-events";
import type { MarketStock } from "../../../src/lib/market";
import {
  checkChosen,
  createDesignTools,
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

describe("the design tools", () => {
  const run = (market: () => Promise<MarketStock[]> = async () => BASE) => {
    const events: DesignEvent[] = [];
    const tools = createDesignTools(event => events.push(event), market);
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
    const tools = createDesignTools(event => events.push(event), market);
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

  it("pass on a limit price for a chosen stock only, once", async () => {
    const { events, tools, call } = run();
    await call(tools.choose_stocks, { symbols: ["META"], reason: "Social" });
    const limit = { type: "limit-buy" as const, symbol: "meta", price: 500 };

    expect(await call(tools.add_rule, limit)).toBe("Added.");
    expect(await call(tools.add_rule, limit)).toMatch(/already/);
    expect(await call(tools.add_rule, { ...limit, symbol: "RDDT" })).toMatch(
      /chosen/
    );
    expect(events.filter(({ type }) => type === "rule")).toEqual([
      { type: "rule", rule: { ...limit, symbol: "META" } },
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
