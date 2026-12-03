import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  describeRule,
  ruleOf,
  ruleSchema,
  specOf,
  type RuleSpec,
} from "@/features/strategies/rules/spec";

// The same 100 rules the web app is tested drawing: the API has the last word on what a rule is, so it must take every one of them
const catalogue = JSON.parse(
  readFileSync(
    join(__dirname, "../../../../../web/test/fixtures/trading-rules.json"),
    "utf8"
  )
) as {
  rules: RuleSpec[];
};

describe("the catalogue of trading rules", () => {
  it("is taken whole by the API, and every rule comes back from being kept as it was", () => {
    expect(catalogue.rules).toHaveLength(100);
    for (const rule of catalogue.rules) {
      expect(ruleSchema.parse(rule)).toEqual(rule);
      expect(specOf(ruleOf(rule, 1))).toEqual(rule);
      expect(describeRule(rule)).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('never words a rule against trading as one for it, and keeps an "or" inside an "and" in brackets', () => {
    const conditions = catalogue.rules.filter(
      rule => rule.type === "condition"
    );
    for (const rule of conditions) {
      const isNever = rule.type === "condition" && rule.mode === "never";
      expect(
        describeRule(rule).startsWith(
          isNever ? "No trading while" : "Trade while"
        )
      ).toBe(true);
      const nested =
        rule.type === "condition" &&
        "all" in rule.condition &&
        rule.condition.all.some(part => "any" in part);
      if (nested) expect(describeRule(rule)).toMatch(/ and \(.+ or .+\)/);
    }
  });
});
