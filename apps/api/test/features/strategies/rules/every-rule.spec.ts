import { readFileSync } from "node:fs";
import { join } from "node:path";

import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import {
  describeRule,
  ruleOf,
  ruleSchema,
  specOf,
  type RuleSpec,
} from "@/features/strategies/rules/spec";

// The list the MCP server is tested sending, one rule of every type: the API has to take each as it arrives
const rules = JSON.parse(
  readFileSync(
    join(__dirname, "../../../../../mcp/test/testing/every-rule.json"),
    "utf8"
  )
) as RuleSpec[];

describe("one rule of every type, as an agent sends it", () => {
  it("covers every type there is", () => {
    const types = rules.map(({ type }) => type).sort();
    expect(types).toEqual(Object.values(RULE_TYPE).sort());
  });

  it("is taken, kept as it was and put in words", () => {
    for (const rule of rules) {
      expect(ruleSchema.parse(rule)).toEqual(rule);
      expect(specOf(ruleOf(rule, 1))).toEqual(rule);
      expect(describeRule(rule)).not.toMatch(/undefined|NaN|\[object/);
    }
  });
});
