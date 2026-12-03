import type { RuleSpec } from "./spec";
import type { StrategyRow } from "@/features/strategies/types/rules.types";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

const LOSS_ROW = "Loss you can live with";

// A strategy has one of each of these; a second would say two things about the same limit, and which one counted would be a guess
const ONE_ONLY: RuleSpec["type"][] = [
  RULE_TYPE.budget,
  RULE_TYPE.maxWeight,
  RULE_TYPE.minLiquidity,
  RULE_TYPE.approval,
  RULE_TYPE.portfolioStop,
  RULE_TYPE.schedule,
  RULE_TYPE.maxPerBuy,
  RULE_TYPE.maxInvested,
  RULE_TYPE.buyDip,
  RULE_TYPE.trailingStop,
  RULE_TYPE.minHold,
  RULE_TYPE.sellBy,
];

// The kinds of rule that appear more than once in a list that should have them once
export const repeatedKinds = (rules: RuleSpec[]) =>
  ONE_ONLY.filter(kind => rules.filter(rule => rule.type === kind).length > 1);

// The kind of this rule if the list already has one and only one is allowed, so adding it would say the same limit twice
export const alreadyHas = (rules: RuleSpec[], added: RuleSpec) =>
  ONE_ONLY.includes(added.type) && rules.some(rule => rule.type === added.type)
    ? added.type
    : undefined;

// What the rows beside the rules say about the loss the person can live with is the portfolio stop, so they are kept the same
function summaryFor(summary: StrategyRow[], rules: RuleSpec[]): StrategyRow[] {
  const stop = rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const others = summary.filter(({ label }) => label !== LOSS_ROW);
  if (!stop) return others;

  const row = {
    label: LOSS_ROW,
    term: "Max drawdown limit",
    value: `−${Math.round(stop.limit * 100)}%`,
  };
  return [...others.slice(0, 2), row, ...others.slice(2)];
}

// Who set the rules, which the strategy says beside them: the person's own, or an AI's of theirs (an agent through the MCP), so a person can tell
// what they chose from what was chosen for them before they confirm it
export type RulesSetBy = "person" | "agent";

const ASSUMPTION: Record<RulesSetBy, string> = {
  person:
    "These are the rules as you set them, not as first read from your idea.",
  agent:
    "These are the rules your AI set from your idea, not as first read by the app. Read them, change what you want, then confirm.",
};

// The strategy with these rules in place of the ones it had. What follows from them (the budget, the loss row) follows here too. The research
// is done afterwards, in a notebook, on the rules as they stand when they are confirmed, so nothing else has to be worked out again.
export function withRules(
  record: StrategyRecord,
  rules: RuleSpec[],
  setBy: RulesSetBy = "person"
): StrategyRecord {
  const budget =
    rules.find(rule => rule.type === RULE_TYPE.budget)?.amount ?? record.budget;
  return {
    ...record,
    rules,
    budget,
    summary: summaryFor(record.summary, rules),
    assumption: ASSUMPTION[setBy],
  };
}
