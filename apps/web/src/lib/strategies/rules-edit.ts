import { RULE_TYPE } from "@/constants/rules";
import type { RuleSpec } from "@/lib/rules/spec";
import type { StrategyRow } from "@/types/rules";
import type { StrategyRecord } from "@/types/store";

const LOSS_ROW = "Loss you can live with";

// A strategy has one of each of these; a second would say two things about the same limit, and which one counted would be a guess
const ONE_ONLY: RuleSpec["type"][] = [
  RULE_TYPE.budget,
  RULE_TYPE.maxWeight,
  RULE_TYPE.minLiquidity,
  RULE_TYPE.approval,
  RULE_TYPE.portfolioStop,
  RULE_TYPE.schedule,
  RULE_TYPE.split,
  RULE_TYPE.pickTop,
];

// The kinds of rule that appear more than once in a list that should have them once
export const findRepeatedKinds = (rules: RuleSpec[]) =>
  ONE_ONLY.filter(kind => rules.filter(rule => rule.type === kind).length > 1);

// What the rows beside the rules say about the loss the person can live with is the portfolio stop, so they are kept the same
function updateSummary(
  summary: StrategyRow[],
  rules: RuleSpec[]
): StrategyRow[] {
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

// The strategy with these rules in place of the ones it had. What follows from them (the budget, the loss row) follows here too. The research
// is done afterwards, in a notebook, on the rules as they stand when they are confirmed, so nothing else has to be worked out again.
export function withRules(
  record: StrategyRecord,
  rules: RuleSpec[]
): StrategyRecord {
  const budget =
    rules.find(rule => rule.type === RULE_TYPE.budget)?.amount ?? record.budget;
  return {
    ...record,
    rules,
    budget,
    summary: updateSummary(record.summary, rules),
    assumption:
      "These are the rules as you set them, not as first read from your idea.",
  };
}
