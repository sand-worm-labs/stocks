import { vaultSignals } from "@/features/invest/vault-signals";
import {
  notCarried,
  vaultMoreRules,
  vaultRules,
} from "@/features/invest/vault-terms";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";

const STOCKS = ["NVDAc", "AMDc"];
const above = (value: number) => ({
  left: { symbol: "NVDAc", indicator: { kind: "price" as const } },
  op: ">" as const,
  right: { value },
});

// How the stocks are picked and the money split can't be held to by a vault, which is made with equal parts
type Carried = Exclude<RuleSpec["type"], "split" | "pick-top">;
const REFUSED: RuleSpec[] = [
  { type: "split", by: "volatility" },
  { type: "pick-top", by: "momentum", count: 1 },
];

// One of every type there is, and what each must turn into: the contract's own number, or a signal the keeper posts
const EVERY: Record<Carried, { rule: RuleSpec; becomes: object }> = {
  budget: {
    rule: { type: "budget", amount: 200 },
    becomes: { budget: 200_000_000n },
  },
  "max-weight": {
    rule: { type: "max-weight", limit: 0.6 },
    becomes: { maxWeightBps: 6_000 },
  },
  "min-liquidity": {
    rule: { type: "min-liquidity", amount: 5_000 },
    becomes: { minPoolDepth: 5_000_000_000n },
  },
  approval: {
    rule: { type: "approval" },
    becomes: { approvalRequired: true },
  },
  "stop-loss": {
    rule: { type: "stop-loss", limit: 0.1 },
    becomes: { stopLossBps: 1_000 },
  },
  "take-profit": {
    rule: { type: "take-profit", limit: 0.5 },
    becomes: { takeProfitBps: 5_000 },
  },
  "portfolio-stop": {
    rule: { type: "portfolio-stop", limit: 0.2 },
    becomes: { portfolioStopBps: 2_000 },
  },
  condition: {
    rule: { type: "condition", mode: "only", condition: above(1) },
    becomes: { buyNeedsSignal: true },
  },
  schedule: {
    rule: { type: "schedule", every: "week", weekdays: [1, 3] },
    becomes: {
      schedule: {
        every: 2,
        interval: 1,
        weekdays: 5,
        day: 0,
        month: 0,
        from: 0,
      },
    },
  },
  "max-per-buy": {
    rule: { type: "max-per-buy", amount: 25 },
    becomes: { maxPerBuy: 25_000_000n },
  },
  "max-invested": {
    rule: { type: "max-invested", amount: 150 },
    becomes: { maxInvested: 150_000_000n },
  },
  "limit-buy": {
    rule: { type: "limit-buy", symbol: "AMDc", price: 90 },
    becomes: { limitBuy: [0n, 90_000_000n] },
  },
  "buy-dip": {
    rule: { type: "buy-dip", fall: 0.1, days: 5 },
    becomes: { buyNeedsSignal: true },
  },
  "buy-when": {
    rule: { type: "buy-when", condition: above(1) },
    becomes: { buyNeedsSignal: true },
  },
  "trailing-stop": {
    rule: { type: "trailing-stop", limit: 0.15 },
    becomes: { trailingStopBps: 1_500 },
  },
  "limit-sell": {
    rule: { type: "limit-sell", symbol: "NVDAc", price: 200 },
    becomes: { limitSell: [200_000_000n, 0n] },
  },
  "min-hold": {
    rule: { type: "min-hold", days: 7 },
    becomes: { minHoldSeconds: 604_800 },
  },
  "sell-by": {
    rule: { type: "sell-by", date: "2027-01-01" },
    becomes: { sellAfter: 1_798_761_600n },
  },
  "sell-when": {
    rule: { type: "sell-when", condition: above(1) },
    becomes: { sellsOnSignal: true },
  },
  "sell-on-fall": {
    rule: { type: "sell-on-fall", fall: 0.05, days: 3, share: 0.5 },
    becomes: { fallSellBps: 5_000 },
  },
};

describe("every kind of rule, in a vault", () => {
  it("has an answer for every type there is", () => {
    const answered = [...Object.keys(EVERY), ...REFUSED.map(one => one.type)];
    expect(answered.sort()).toEqual(Object.values(RULE_TYPE).sort());
  });

  it.each(REFUSED)("refuses $type, saying why", rule => {
    expect(() => vaultRules([rule], STOCKS.length)).toThrow("equal parts");
  });

  it.each(Object.entries(EVERY))("carries %s", (_, { rule, becomes }) => {
    const made = {
      ...vaultRules([rule], STOCKS.length),
      ...vaultMoreRules([rule], STOCKS),
    };
    expect(made).toMatchObject(becomes);
    expect(notCarried([rule], STOCKS)).toEqual([]);
  });

  it("says when a price limit names a stock the vault doesn't hold", () => {
    const rule: RuleSpec = { type: "limit-buy", symbol: "TSLAc", price: 1 };
    expect(notCarried([rule], STOCKS)).toEqual(["limit-buy"]);
  });

  it("refuses two fall rules that sell different shares", () => {
    const rules: RuleSpec[] = [
      { type: "sell-on-fall", fall: 0.05, days: 3, share: 0.5 },
      { type: "sell-on-fall", fall: 0.1, days: 5 },
    ];
    expect(() => vaultMoreRules(rules, STOCKS)).toThrow("one share");
  });
});

describe("what the keeper posts for the rules the vault can't work out", () => {
  const series = [
    { symbol: "NVDAc", series: [100, 110, 120, 130, 100] },
    { symbol: "AMDc", series: [50, 50, 50, 50, 50] },
  ];
  const signals = (rules: RuleSpec[]) => vaultSignals(rules, STOCKS, series);
  const answer = (rules: RuleSpec[], key: "canBuy" | "isSellDue") =>
    signals(rules).map(one => one[key]);

  it("opens buying only while the conditions allow it", () => {
    const only: RuleSpec = {
      type: "condition",
      mode: "only",
      condition: above(90),
    };
    const never: RuleSpec = { ...only, mode: "never" };
    expect(answer([only], "canBuy")).toEqual([true, true]);
    expect(answer([never], "canBuy")).toEqual([false, false]);
    const when: RuleSpec = { type: "buy-when", condition: above(1_000) };
    expect(answer([when], "canBuy")).toEqual([false, false]);
  });

  it("opens a dip buy for the stock that has dipped, and no other", () => {
    const dip: RuleSpec = { type: "buy-dip", fall: 0.2, days: 5 };
    expect(answer([dip], "canBuy")).toEqual([true, false]);
  });

  it("calls a sale due when the condition is true or the fall is deep enough", () => {
    const when: RuleSpec = { type: "sell-when", condition: above(90) };
    expect(answer([when], "isSellDue")).toEqual([true, true]);
    const fall: RuleSpec = { type: "sell-on-fall", fall: 0.2, days: 1 };
    expect(signals([fall]).map(one => one.isFallDue)).toEqual([true, false]);
  });

  it("says no to everything when the prices aren't there", () => {
    const rules: RuleSpec[] = [
      { type: "buy-when", condition: above(1) },
      { type: "sell-when", condition: above(1) },
    ];
    const none = vaultSignals(rules, STOCKS, []);
    expect(none.every(one => !one.canBuy && !one.isSellDue)).toBe(true);
  });
});
