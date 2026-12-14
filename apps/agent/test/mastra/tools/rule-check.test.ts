import { describe, expect, it } from "vitest";

import type { RuleInput } from "../../../src/mastra/tools/design-events";
import {
  cleanRule,
  findRuleProblem,
} from "../../../src/mastra/tools/rule-check";
import { withBaseSymbols } from "../../../src/mastra/tools/rule-stocks";
import { RULE_TYPE } from "../../../src/mastra/tools/rules.constants";

const isAbove = (symbol: string, value: number) => ({
  left: { symbol, indicator: { kind: "price" } },
  op: ">",
  right: { value },
});

const RULES: RuleInput[] = [
  { type: "budget", amount: 500 },
  { type: "max-weight", limit: 0.25 },
  { type: "min-liquidity", amount: 100_000 },
  { type: "approval" },
  { type: "stop-loss", limit: 0.1 },
  { type: "take-profit", limit: 2 },
  { type: "portfolio-stop", limit: 0.2 },
  { type: "condition", mode: "never", condition: isAbove("AAPLc", 100) },
  { type: "schedule", every: "week", weekdays: [1] },
  { type: "max-per-buy", amount: 50 },
  { type: "max-invested", amount: 200 },
  { type: "limit-buy", symbol: "AAPLc", price: 90 },
  { type: "buy-dip", fall: 0.1, days: 5 },
  { type: "buy-when", condition: isAbove("AAPLc", 100) },
  { type: "trailing-stop", limit: 0.15 },
  { type: "limit-sell", symbol: "AAPLc", price: 120 },
  { type: "min-hold", days: 30 },
  { type: "sell-by", date: "2027-03-31" },
  { type: "sell-when", condition: isAbove("AAPLc", 100) },
  { type: "sell-on-fall", fall: 0.1, days: 15, share: 0.5 },
  { type: "split", by: "volatility" },
  { type: "pick-top", by: "momentum", count: 3 },
];

describe("what is wrong with a rule the model writes", () => {
  it("is nothing for each kind of rule written right, which is passed on whole", () => {
    expect(RULES.map(({ type }) => type).sort()).toEqual(
      Object.values(RULE_TYPE).sort()
    );
    for (const rule of RULES) {
      expect(findRuleProblem(rule, [])).toBeUndefined();
      expect(cleanRule(rule)).toEqual(rule);
    }
  });

  it("is a missing field", () => {
    expect(findRuleProblem({ type: "budget" }, [])).toMatch(/amount/);
    expect(findRuleProblem({ type: "portfolio-stop" }, [])).toMatch(/limit/);
    expect(findRuleProblem({ type: "limit-buy", price: 9 }, [])).toMatch(
      /symbol/
    );
    expect(findRuleProblem({ type: "buy-dip", fall: 0.1 }, [])).toMatch(/days/);
  });

  it("is a percent written as a whole number", () => {
    expect(findRuleProblem({ type: "max-weight", limit: 20 }, [])).toMatch(
      /fraction/
    );
    expect(findRuleProblem({ type: "buy-dip", fall: 10, days: 5 }, [])).toMatch(
      /fraction/
    );
  });

  it("is not a fall rule that leaves out how much to sell", () => {
    const rule = { type: "sell-on-fall" as const, fall: 0.15, days: 21 };
    expect(findRuleProblem(rule, [])).toBeUndefined();
    expect(cleanRule(rule)).toStrictEqual(rule);
    expect(findRuleProblem({ ...rule, share: 50 }, [])).toMatch(/fraction/);
  });

  it("allows a second fall rule that says something else", () => {
    const all = { type: "sell-on-fall" as const, fall: 0.15, days: 21 };
    const half = { ...all, fall: 0.1, days: 15, share: 0.5 };
    expect(findRuleProblem(half, [all])).toBeUndefined();
    expect(findRuleProblem(all, [all])).toMatch(/already/);
  });

  it("is a condition in the wrong shape", () => {
    const rule = { type: "buy-when" as const, condition: { above: 100 } };
    expect(findRuleProblem(rule, [])).toMatch(/shape/);
  });

  it("is a rule already added, but not a limit on another stock or another condition", () => {
    expect(
      findRuleProblem({ type: "approval" }, [{ type: "approval" }])
    ).toMatch(/already/);
    const apple = { type: "limit-buy" as const, symbol: "AAPLc", price: 90 };
    expect(findRuleProblem({ ...apple, price: 80 }, [apple])).toMatch(
      /already/
    );
    expect(
      findRuleProblem({ ...apple, symbol: "NVDAc" }, [apple])
    ).toBeUndefined();

    const when = {
      type: "buy-when" as const,
      condition: isAbove("AAPLc", 100),
    };
    const other = { ...when, condition: isAbove("AAPLc", 200) };
    expect(findRuleProblem(when, [when])).toMatch(/already/);
    expect(findRuleProblem(other, [when])).toBeUndefined();
  });
});

describe("the stocks a rule names", () => {
  const onBase = ["AAPLc", "NVDAc"];

  it("are written as Base writes them, in a limit and in a condition", () => {
    const limit = { type: "limit-buy" as const, symbol: "aaplc", price: 90 };
    expect(withBaseSymbols(limit, onBase, ["AAPLc"])).toEqual({
      rule: { ...limit, symbol: "AAPLc" },
    });
    const when = { type: "buy-when" as const, condition: isAbove("nvdac", 1) };
    expect(withBaseSymbols(when, onBase, ["AAPLc"])).toEqual({
      rule: { ...when, condition: isAbove("NVDAc", 1) },
    });
  });

  it("must be on Base, and a limit price on a chosen one", () => {
    const limit = { type: "limit-buy" as const, symbol: "NVDAc", price: 90 };
    expect(withBaseSymbols(limit, onBase, ["AAPLc"])).toEqual({
      problem: "NVDAc isn't one of the chosen stocks.",
    });
    const when = { type: "sell-when" as const, condition: isAbove("TSLA", 1) };
    expect(withBaseSymbols(when, onBase, [])).toEqual({
      problem: "These aren't on Base: TSLA.",
    });
  });
});
