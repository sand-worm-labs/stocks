import { isDeepStrictEqual } from "node:util";

import { describeRule, type RuleSpec } from "./spec";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// Rules a strategy can have several of, told apart by what they say
const REPEATABLE: RuleSpec["type"][] = [
  RULE_TYPE.condition,
  RULE_TYPE.limitBuy,
  RULE_TYPE.limitSell,
  RULE_TYPE.buyWhen,
  RULE_TYPE.sellWhen,
  RULE_TYPE.sellOnFall,
];

const keyOf = (spec: RuleSpec) =>
  REPEATABLE.includes(spec.type) ? describeRule(spec) : spec.type;

/// What saving the rules changed, one short line each. The chat says this instead of listing every rule, and it is worked out from what was
/// saved, so it holds even when an agent's own words do not.
export function ruleChanges(before: RuleSpec[], after: RuleSpec[]) {
  const old = new Map(before.map(spec => [keyOf(spec), spec]));
  const kept = new Set(after.map(keyOf));

  const set = after.flatMap(spec => {
    const was = old.get(keyOf(spec));
    const label = describeRule(spec);
    if (!was) return [`added ${label}`];
    if (isDeepStrictEqual(was, spec)) return [];
    const wasLabel = describeRule(was);
    return [wasLabel === label ? `changed ${label}` : `${wasLabel} → ${label}`];
  });
  const removed = before
    .filter(spec => !kept.has(keyOf(spec)))
    .map(spec => `removed ${describeRule(spec)}`);

  return [...set, ...removed];
}
