import { buyRefusal } from "@/features/strategies/rules/buy-guards";
import { ruleChanges } from "@/features/strategies/rules/rule-changes";
import {
  describeRule,
  ruleOf,
  ruleSchema,
  specOf,
  type RuleSpec,
} from "@/features/strategies/rules/spec";
import { readTradeRule } from "@/features/strategies/rules/trade-readings";
import type { TradeRule } from "@/features/strategies/rules/trade-rules";
import type { Portfolio } from "@/features/strategies/types/holding.types";

const isAbove100 = {
  left: { symbol: "AAPL", indicator: { kind: "price" as const } },
  op: ">" as const,
  right: { value: 100 },
};

const RULES: TradeRule[] = [
  { type: "max-per-buy", amount: 50 },
  { type: "max-invested", amount: 200 },
  { type: "limit-buy", symbol: "AAPL", price: 90 },
  { type: "buy-dip", fall: 0.1, days: 5 },
  { type: "buy-when", condition: isAbove100 },
  { type: "trailing-stop", limit: 0.15 },
  { type: "limit-sell", symbol: "AAPL", price: 120 },
  { type: "min-hold", days: 30 },
  { type: "sell-by", date: "2026-12-31" },
  { type: "sell-when", condition: isAbove100 },
];

// A high of 120, now 90: a quarter below it
const stocks = [{ symbol: "AAPL", series: [100, 120, 110, 90] }];

const purchase = {
  amount: 40,
  invested: 100,
  legs: [{ symbol: "AAPL", price: 90 }],
};

const portfolio: Portfolio = {
  id: "one",
  name: "One",
  brief: "",
  status: "live",
  createdAt: "2026-11-01T00:00:00.000Z",
  startedAt: "2026-11-26T00:00:00.000Z",
  holdings: [
    { symbol: "AAPL", units: 2, entryPrice: 100, cost: 200, value: 250 },
  ],
  cash: 0,
  series: [],
};

const standing = (rule: TradeRule) =>
  readTradeRule(rule, {
    portfolio,
    stocks,
    now: new Date("2026-12-03T00:00:00.000Z"),
  });

const refused = (rule: RuleSpec, change = {}) =>
  buyRefusal([rule], { ...purchase, ...change }, stocks);

describe("rules about buying and selling", () => {
  it("are taken, kept and put in words", () => {
    for (const rule of RULES) {
      expect(ruleSchema.parse(rule)).toEqual(rule);
      expect(specOf(ruleOf(rule, 1))).toEqual(rule);
      expect(describeRule(rule)).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it("refuses a buy over the most for one buy or altogether", () => {
    const perBuy: RuleSpec = { type: "max-per-buy", amount: 50 };
    expect(refused(perBuy)).toBeUndefined();
    expect(refused(perBuy, { amount: 51 })).toContain("per buy");

    const invested: RuleSpec = { type: "max-invested", amount: 200 };
    expect(refused(invested, { amount: 100 })).toBeUndefined();
    expect(refused(invested, { amount: 101 })).toContain("already is");
  });

  it("refuses a buy above the limit price", () => {
    const rule: RuleSpec = { type: "limit-buy", symbol: "AAPL", price: 90 };
    expect(refused(rule)).toBeUndefined();
    const dearer = { legs: [{ symbol: "AAPL", price: 91 }] };
    expect(refused(rule, dearer)).toContain("91.00 now");
  });

  it("allows a dip buy only once the stock has fallen far enough", () => {
    expect(refused({ type: "buy-dip", fall: 0.2, days: 4 })).toBeUndefined();
    expect(refused({ type: "buy-dip", fall: 0.3, days: 4 })).toContain(
      "25% below it"
    );
  });

  it("refuses when a rule can't be checked", () => {
    const dip: RuleSpec = { type: "buy-dip", fall: 0.1, days: 4 };
    expect(buyRefusal([dip], purchase, [])).toContain("no price history");

    const when: RuleSpec = { type: "buy-when", condition: isAbove100 };
    expect(buyRefusal([when], purchase, [])).toContain("can't be checked");
  });

  it("flags a sale once a sell rule is reached, and never refuses a buy for one", () => {
    expect(standing({ type: "trailing-stop", limit: 0.2 }).broken).toBe(true);
    expect(
      standing({ type: "limit-sell", symbol: "AAPL", price: 125 }).broken
    ).toBe(true);
    expect(standing({ type: "sell-by", date: "2026-12-03" }).broken).toBe(true);
    expect(standing({ type: "sell-by", date: "2026-12-04" }).broken).toBe(
      false
    );
    expect(refused({ type: "sell-by", date: "2026-01-01" })).toBeUndefined();
  });

  it("tells two limit prices apart when saying what changed", () => {
    const apple: RuleSpec = { type: "limit-buy", symbol: "AAPL", price: 90 };
    const nvidia: RuleSpec = { type: "limit-buy", symbol: "NVDA", price: 80 };
    expect(ruleChanges([apple], [apple, nvidia])).toEqual([
      "added Buy NVDA at 80 USDC or less",
    ]);
  });

  it("holds back a buy for a condition rule, in either mode", () => {
    const never: RuleSpec = {
      type: "condition",
      mode: "never",
      condition: isAbove100,
    };
    const only: RuleSpec = { ...never, mode: "only" };

    // The latest close is 90, so the price isn't above 100
    expect(refused(never)).toBeUndefined();
    expect(refused(only)).toContain("isn't true");

    const risen = [{ symbol: "AAPL", series: [100, 101] }];
    expect(buyRefusal([never], purchase, risen)).toContain("is true");
    expect(buyRefusal([only], purchase, risen)).toBeUndefined();
  });

  it("refuses when there are too few days to work a condition out", () => {
    const longAverage = {
      left: { symbol: "AAPL", indicator: { kind: "price" as const } },
      op: ">" as const,
      right: {
        symbol: "AAPL",
        indicator: { kind: "sma" as const, days: 200 },
      },
    };
    const never: RuleSpec = {
      type: "condition",
      mode: "never",
      condition: longAverage,
    };
    expect(refused(never)).toContain("can't be checked");
  });

  it("refuses a buy of a stock whose pool is below the liquidity floor", () => {
    const floor: RuleSpec = { type: "min-liquidity", amount: 100_000 };
    const pool = (liquidity?: number) => {
      const listed = [{ ...stocks[0]!, liquidity }];
      return buyRefusal([floor], purchase, listed);
    };

    expect(pool(100_000)).toBeUndefined();
    expect(pool(99_999)).toContain("AAPL's pool");
    expect(pool(undefined)).toContain("couldn't be read");
  });

  it("holds a stock to its limit price however the rule spells it", () => {
    const rule: RuleSpec = { type: "limit-buy", symbol: "aapl", price: 80 };
    expect(refused(rule)).toContain("90.00 now");
  });

  it("never lets what is put in go past the budget", () => {
    const budget: RuleSpec = { type: "budget", amount: 140 };
    expect(refused(budget)).toBeUndefined();
    expect(refused(budget, { amount: 41 })).toContain("100.00 USDC already is");
  });
});
