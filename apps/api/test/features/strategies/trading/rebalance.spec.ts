import {
  planRebalance,
  rebalanceLines,
} from "@/features/strategies/trading/rebalance";
import { positionsOf } from "@/features/money/ledger";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

// A trading strategy as the ledger has it: what was deposited, and what it bought
const strategy = (
  held: Record<string, number>,
  cash: number,
  cap?: number,
  plan: Record<string, number> = held
): StrategyRecord =>
  ({
    id: "s",
    ownerId: "u",
    status: "live",
    funding: { mode: "testnet", amount: 0 },
    rules: cap ? [{ type: "max-weight", limit: cap }] : [],
    strategy: {
      name: "s",
      schedule: "monthly",
      root: {
        type: "rebalance",
        drift: 0.05,
        every: "weekly",
        child: { type: "cash" },
      },
    },
    orders: Object.entries(plan).map(([symbol, spend]) => ({
      symbol,
      spend,
      receive: spend,
      impact: 0,
    })),
    ledger: [
      { kind: "deposit", usdc: 1_000_000, at: "2026-11-01T00:00:00Z" },
      ...Object.entries(held).map(([symbol, units]) => ({
        kind: "buy" as const,
        symbol,
        units,
        price: 1,
        usdc: -units,
        at: "2026-11-01T00:00:00Z",
      })),
      {
        kind: "withdraw",
        usdc: -(
          1_000_000 -
          Object.values(held).reduce((sum, units) => sum + units, 0) -
          cash
        ),
        at: "2026-11-01T00:00:00Z",
      },
    ],
    events: [],
  }) as unknown as StrategyRecord;

const priced = (prices: Record<string, number>) => (symbol: string) =>
  prices[symbol];

describe("planning a rebalance", () => {
  it("brings one stock that is all of the strategy down to its cap, and keeps the rest as cash", () => {
    const plan = planRebalance(strategy({ A: 100 }, 0, 0.35), priced({ A: 1 }));

    expect(plan.isNeeded).toBe(true);
    expect(plan.trades).toHaveLength(1);
    expect(plan.trades[0]).toMatchObject({ symbol: "A", side: "sell" });
    expect(plan.after[0]!.weight).toBeCloseTo(0.35, 2);
    expect(plan.cashAfter).toBeGreaterThan(60);
  });

  it("trades nothing while every stock is inside its band and its cap, since a trade costs a fee to change nothing worth changing", () => {
    // Four stocks at a quarter each, no cap, and one has drifted by 3% of the strategy: inside the 5% band
    const plan = planRebalance(
      strategy({ A: 28, B: 24, C: 24, D: 24 }, 0, undefined, {
        A: 25,
        B: 25,
        C: 25,
        D: 25,
      }),
      priced({ A: 1, B: 1, C: 1, D: 1 })
    );
    expect(plan.isNeeded).toBe(false);
    expect(plan.trades).toEqual([]);
  });

  it("sells what has drifted over its band and spends it on what has drifted under, with the fees counted", () => {
    const plan = planRebalance(
      strategy({ A: 40, B: 20, C: 20, D: 20 }, 0, undefined, {
        A: 25,
        B: 25,
        C: 25,
        D: 25,
      }),
      priced({ A: 1, B: 1, C: 1, D: 1 })
    );

    expect(plan.trades.find(({ symbol }) => symbol === "A")).toMatchObject({
      side: "sell",
    });
    expect(
      plan.trades.filter(({ side }) => side === "buy").length
    ).toBeGreaterThan(0);
    expect(plan.fees).toBeGreaterThan(0);
    expect(
      plan.after.find(({ symbol }) => symbol === "A")!.weight
    ).toBeLessThan(0.3);
  });

  it("never buys with money it does not have", () => {
    const plan = planRebalance(
      strategy({ A: 40, B: 20, C: 20, D: 20 }, 0, undefined, {
        A: 25,
        B: 25,
        C: 25,
        D: 25,
      }),
      priced({ A: 1, B: 1, C: 1, D: 1 })
    );
    expect(plan.cashAfter).toBeGreaterThanOrEqual(-1e-9);
  });

  it("leaves alone a stock it has no price for, and says so", () => {
    const plan = planRebalance(
      strategy({ A: 100, B: 100 }, 0, 0.3),
      priced({ A: 1 })
    );
    expect(plan.unpriced).toEqual(["B"]);
    expect(plan.trades.every(({ symbol }) => symbol !== "B")).toBe(true);
  });

  it("does not buy a stock that is not held, because a person who sold one meant to", () => {
    const plan = planRebalance(
      strategy({ A: 50 }, 50, undefined, { A: 25, B: 25 }),
      priced({ A: 1, B: 1 })
    );
    expect(plan.trades.every(({ symbol }) => symbol !== "B")).toBe(true);
  });

  it("is not moved by a hair over its band or its cap", () => {
    const plan = planRebalance(
      strategy({ A: 20.00001, B: 79.99999 }, 0, 0.8, { A: 20, B: 80 }),
      priced({ A: 1, B: 1 })
    );
    expect(plan.isNeeded).toBe(false);
  });
});

describe("a rebalance by rules that split or rank", () => {
  // A strategy of A and B, holding A, whose ranking now picks B
  const ranked = () => {
    const record = strategy({ A: 100 }, 0, undefined, { A: 100 });
    return {
      ...record,
      rules: [{ type: "pick-top", by: "momentum", count: 1 }],
      strategy: {
        ...record.strategy,
        root: {
          type: "group",
          weighting: "equal",
          children: [
            { node: { type: "asset", symbol: "A" } },
            { node: { type: "asset", symbol: "B" } },
          ],
        },
      },
    } as unknown as StrategyRecord;
  };

  it("sells what the ranking dropped and buys what it now picks, held or not", () => {
    const plan = planRebalance(
      ranked(),
      priced({ A: 1, B: 1 }),
      new Map([["B", 1]])
    );

    expect(plan.trades.map(({ symbol, side }) => [symbol, side])).toEqual([
      ["A", "sell"],
      ["B", "buy"],
    ]);
    expect(plan.after.find(one => one.symbol === "B")!.weight).toBeGreaterThan(
      0.99
    );
  });

  it("sells a dropped stock even when it is within the band", () => {
    const record = strategy({ A: 3, B: 97 }, 0, undefined, { A: 3, B: 97 });
    const held = {
      ...record,
      strategy: ranked().strategy,
    } as StrategyRecord;
    const plan = planRebalance(
      held,
      priced({ A: 1, B: 1 }),
      new Map([["B", 1]])
    );
    expect(plan.trades[0]).toMatchObject({ symbol: "A", side: "sell" });
  });

  it("keeps to the plan made at research when there are no shares to go by", () => {
    const plan = planRebalance(ranked(), priced({ A: 1, B: 1 }));
    expect(plan.isNeeded).toBe(false);
  });
});

describe("the ledger lines of a rebalance", () => {
  it("take a sale's fee off what comes in and add a purchase's to what goes out, so cash and stocks come to what the plan said", () => {
    const record = strategy({ A: 40, B: 20, C: 20, D: 20 }, 0, undefined, {
      A: 25,
      B: 25,
      C: 25,
      D: 25,
    });
    const plan = planRebalance(record, priced({ A: 1, B: 1, C: 1, D: 1 }));
    const lines = rebalanceLines(plan, "2026-11-28T00:00:00Z");
    const after = positionsOf([...(record.ledger ?? []), ...lines]);

    expect(after.cash).toBeCloseTo(plan.cashAfter, 6);
    expect(
      lines
        .filter(({ kind }) => kind === "sell")
        .every(({ units }) => (units ?? 0) < 0)
    ).toBe(true);
    expect(lines.reduce((sum, { fee = 0 }) => sum + fee, 0)).toBeCloseTo(
      plan.fees,
      9
    );
  });
});
