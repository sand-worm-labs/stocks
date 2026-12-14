import { findRulesProblem } from "@/features/strategies/rules/rule-problems";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

const record = {
  rules: [{ type: "sell-by", date: "2026-01-01" }],
  strategy: {
    root: {
      type: "group",
      weighting: "equal",
      children: [{ node: { type: "asset", symbol: "AAPLc" } }],
    },
  },
} as unknown as StrategyRecord; // only what the check reads

const problem = (rule: RuleSpec) =>
  findRulesProblem([rule], record, "2026-12-04");

describe("a rule that can't mean what it says", () => {
  it.each<RuleSpec>([
    { type: "sell-by", date: "2020-01-01" },
    { type: "sell-by", date: "2027-02-31" },
    { type: "schedule", every: "year", day: 31, month: 2 },
    { type: "limit-buy", symbol: "FAKEc", price: 1 },
    {
      type: "sell-when",
      condition: {
        left: { symbol: "AAPLc", indicator: { kind: "price" } },
        op: ">",
        right: { symbol: "AAPLc", indicator: { kind: "price" } },
      },
    },
  ])("is refused: %j", rule => {
    expect(problem(rule)).toBeDefined();
  });

  it("is a ranking that would hold every stock", () => {
    expect(problem({ type: "pick-top", by: "momentum", count: 1 })).toContain(
      "would hold them all"
    );
  });

  it("is let be when it was there before", () => {
    expect(problem({ type: "sell-by", date: "2026-01-01" })).toBeUndefined();
  });

  it("is not one that is ahead and about a stock it holds", () => {
    expect(problem({ type: "sell-by", date: "2027-03-31" })).toBeUndefined();
    expect(
      problem({ type: "limit-buy", symbol: "AAPLc", price: 1 })
    ).toBeUndefined();
  });
});
