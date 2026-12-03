import { describe, expect, it } from "vitest";

import {
  addable,
  fieldOf,
  hasBudget,
  ruleWith,
  withoutRule,
  withRule,
} from "@/lib/rules/edit";
import type { RuleSpec } from "@/lib/rules/spec";

describe("setting rules one at a time", () => {
  it("starts with none, and offers every kind", () => {
    expect(hasBudget([])).toBe(false);
    expect(addable([]).map(({ type }) => type)).toEqual([
      "budget",
      "max-weight",
      "min-liquidity",
      "portfolio-stop",
      "stop-loss",
      "take-profit",
      "approval",
      "schedule",
    ]);
  });

  it("offers only the kinds not yet there, since there is one of each", () => {
    const rules: RuleSpec[] = [{ type: "budget", amount: 300 }];
    expect(hasBudget(rules)).toBe(true);
    expect(addable(rules).map(({ type }) => type)).not.toContain("budget");
  });

  it("reads a rule's number as the person says it, and writes it back as the app keeps it", () => {
    expect(fieldOf({ type: "max-weight", limit: 0.35 })).toEqual({
      value: 35,
      unit: "%",
    });
    expect(fieldOf({ type: "min-liquidity", amount: 100_000 })).toEqual({
      value: 100_000,
      unit: "$",
    });
    expect(fieldOf({ type: "approval" })).toBeUndefined();
    expect(ruleWith("max-weight", 25)).toEqual({
      type: "max-weight",
      limit: 0.25,
    });
    expect(ruleWith("budget", 1500)).toEqual({ type: "budget", amount: 1500 });
    expect(ruleWith("approval")).toEqual({ type: "approval" });
  });

  it("refuses a number that can't be that rule's", () => {
    expect(ruleWith("budget", 0)).toBeUndefined();
    expect(ruleWith("max-weight", 120)).toBeUndefined();
    expect(ruleWith("stop-loss", Number.NaN)).toBeUndefined();
    expect(ruleWith("budget")).toBeUndefined();
  });

  it("adds a rule, changes the one of its kind, and takes one away", () => {
    const added = withRule([], { type: "budget", amount: 500 });
    const changed = withRule(added, { type: "budget", amount: 800 });
    expect(changed).toEqual([{ type: "budget", amount: 800 }]);
    expect(withoutRule(changed, 0)).toEqual([]);
  });

  it("removes only the rule asked for, however many there are of its kind", () => {
    const apple = { type: "limit-buy", symbol: "AAPLc", price: 90 } as const;
    const nvidia = { type: "limit-buy", symbol: "NVDAc", price: 80 } as const;
    expect(withoutRule([apple, nvidia], 1)).toEqual([apple]);
  });

  it("keeps how long a portfolio stop pauses when its limit changes", () => {
    expect(
      withRule([{ type: "portfolio-stop", limit: 0.25, pause: 63 }], {
        type: "portfolio-stop",
        limit: 0.3,
      })
    ).toEqual([{ type: "portfolio-stop", limit: 0.3, pause: 63 }]);
  });
});
