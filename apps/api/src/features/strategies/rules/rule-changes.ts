import { findNewVersion } from "@/features/strategies/lifecycle/versions";
import { isDeepStrictEqual } from "node:util";

import { buildRulesView } from "./rules-view";
import { describeRule, type RuleSpec } from "./spec";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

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
export function describeRuleChanges(before: RuleSpec[], after: RuleSpec[]) {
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

/// What a change to the rules answers with: the rules as they are now, what changed, whether the research no longer holds, and the
/// new version the change started, the earlier one keeping its research
export function buildRuleAnswer(before: StrategyRecord, after: StrategyRecord) {
  const view = buildRulesView(after, []);
  const changes = describeRuleChanges(before.rules, after.rules);
  const isResearchDiscarded =
    before.stage !== "rules" && after.stage === "rules";
  const newVersion = findNewVersion(before, after);
  return { ...view, changes, isResearchDiscarded, newVersion };
}
