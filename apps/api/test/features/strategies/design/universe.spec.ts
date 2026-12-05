import {
  getUniverse,
  UniverseError,
  withUniverseChanges,
} from "@/features/strategies/design/universe";
import type { Strategy } from "@/features/strategies/types/strategy.types";

const picks = (from: string[], count = from.length): Strategy => ({
  name: "Test",
  schedule: "monthly",
  root: {
    type: "rebalance",
    drift: 0.05,
    every: "weekly",
    child: {
      type: "filter",
      pick: "top",
      count,
      by: { kind: "return", days: 126 },
      from,
    },
  },
});

describe("changing the stocks a strategy is about", () => {
  it("takes a stock out, and a filter that took every stock still takes every one it has", () => {
    const next = withUniverseChanges(picks(["A", "B", "C"]), {
      remove: ["B"],
      add: [],
    });
    expect(getUniverse(next)).toEqual(["A", "C"]);
    expect(next.root).toMatchObject({ child: { count: 2 } });
  });

  it("puts a stock in, and a filter that took every stock takes the new one too", () => {
    const next = withUniverseChanges(picks(["A", "B"]), {
      remove: [],
      add: ["C"],
    });
    expect(getUniverse(next)).toEqual(["A", "B", "C"]);
    expect(next.root).toMatchObject({ child: { count: 3 } });
  });

  it("leaves a filter that picks the best few picking the same number", () => {
    const next = withUniverseChanges(picks(["A", "B", "C", "D", "E"], 3), {
      remove: [],
      add: ["F"],
    });
    expect(next.root).toMatchObject({ child: { count: 3 } });
  });

  it("does not change the strategy it was given", () => {
    const before = picks(["A", "B", "C"]);
    withUniverseChanges(before, { remove: ["A"], add: ["D"] });
    expect(getUniverse(before)).toEqual(["A", "B", "C"]);
  });

  it("turns a stock held outright into cash", () => {
    const strategy: Strategy = {
      name: "Two",
      schedule: "monthly",
      root: {
        type: "group",
        weighting: "equal",
        children: [
          { node: { type: "asset", symbol: "A" } },
          { node: { type: "asset", symbol: "B" } },
        ],
      },
    };
    const next = withUniverseChanges(strategy, { remove: ["A"], add: [] });
    expect(getUniverse(next)).toEqual(["B"]);
  });

  it("puts a stock into a plain list, and a swap leaves no cash behind", () => {
    const list: Strategy = {
      name: "Two",
      schedule: "monthly",
      root: {
        type: "group",
        weighting: "equal",
        children: [
          { node: { type: "asset", symbol: "A" } },
          { node: { type: "asset", symbol: "B" } },
        ],
      },
    };
    const next = withUniverseChanges(list, { remove: ["A"], add: ["C"] });
    expect(next.root).toMatchObject({
      children: [{ node: { symbol: "B" } }, { node: { symbol: "C" } }],
    });
  });

  it("refuses to take out what the strategy was not about", () => {
    expect(() =>
      withUniverseChanges(picks(["A"]), { remove: ["Z"], add: [] })
    ).toThrow(UniverseError);
    expect(() =>
      withUniverseChanges(picks(["A"]), { remove: ["Z"], add: [] })
    ).toThrow(/Z isn't one of the stocks/);
  });

  it("refuses to leave the strategy with nothing", () => {
    expect(() =>
      withUniverseChanges(picks(["A"]), { remove: ["A"], add: [] })
    ).toThrow(/no stocks/);
  });

  it("refuses to add to a strategy that has no list of stocks to add to, rather than adding them where they change nothing", () => {
    const strategy: Strategy = {
      name: "One",
      schedule: "monthly",
      root: { type: "asset", symbol: "A" },
    };
    expect(() =>
      withUniverseChanges(strategy, { remove: [], add: ["B"] })
    ).toThrow(/no list to add to/);
  });
});
