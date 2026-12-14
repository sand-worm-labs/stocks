import { RULE_TYPE } from "@/constants/rules";
import type { RuleSpec } from "@/lib/rules/spec";
import type { TestChoices, TestPlan } from "@/types/backtest-plan";

// The same limits the API holds these to, checked here so the card can say what is wrong before anything is sent
const MIN_PERIOD_DAYS = 90;
const MAX_PERIOD_DAYS = 3650;
const MAX_SLIPPAGE = 0.02;
const MAX_PAUSE_DAYS = 252;
// Under this a return isn't a yearly one, and the test says little about the plan
export const SHORT_PERIOD_DAYS = 360;

/// The card as it opens: what was chosen for the run before, and the rules as they stand
// What tells one ranking from another, with a weight left out counting once
const describePick = (pick: TestChoices["pick"]) => {
  if (!pick) return "";
  const { by, count, weights = {} } = pick;
  const { price = 1, business = 1, value = 1 } = weights;
  const marks = by === "score" ? `${price}${business}${value}` : "";
  return `${by} ${count} ${marks}`;
};

export function startingChoices({
  settings,
  limits,
  hasSchedule,
}: TestPlan): TestChoices {
  const { rebalanceDays, ...others } = settings;
  return {
    // Rules that name the buying days leave nothing to rebalance, even if an earlier run had a setting for it
    settings: hasSchedule ? others : { ...others, rebalanceDays },
    ...limits,
  };
}

const isWithin = (value: number | undefined, from: number, to: number) =>
  value === undefined || (value >= from && value <= to);

/// What stops it from running, in words, or nothing when it can
export function findProblem({
  settings,
  lossLimit,
  pauseDays,
  maxWeight,
  pick,
}: TestChoices) {
  if (pick && !(pick.count >= 1 && Number.isInteger(pick.count)))
    return "Hold at least 1 stock.";
  if (!isWithin(settings.periodDays, MIN_PERIOD_DAYS, MAX_PERIOD_DAYS))
    return `Test between ${MIN_PERIOD_DAYS} and ${MAX_PERIOD_DAYS} days.`;
  if (!isWithin(settings.slippage, 0, MAX_SLIPPAGE))
    return `Slippage can be from 0 to ${MAX_SLIPPAGE * 100}%.`;
  if (lossLimit !== undefined && !(lossLimit > 0 && lossLimit <= 1))
    return "A loss limit is between 1% and 100%.";
  if (maxWeight !== undefined && !(maxWeight > 0 && maxWeight <= 1))
    return "The most in one stock is between 1% and 100%.";
  if (!isWithin(pauseDays, 1, MAX_PAUSE_DAYS))
    return `The wait can be from 1 to ${MAX_PAUSE_DAYS} trading days.`;
  return undefined;
}

/// The rules the card changed: those to set, and the kinds to take out
export function listRuleChanges({ limits }: TestPlan, choices: TestChoices) {
  const set: RuleSpec[] = [];
  const remove: RuleSpec["type"][] = [];
  const { lossLimit, pauseDays, maxWeight, split, pick } = choices;

  const isStopChanged =
    lossLimit !== limits.lossLimit ||
    (lossLimit !== undefined && pauseDays !== limits.pauseDays);
  if (isStopChanged && lossLimit === undefined)
    remove.push(RULE_TYPE.portfolioStop);
  if (isStopChanged && lossLimit !== undefined)
    set.push({
      type: RULE_TYPE.portfolioStop,
      limit: lossLimit,
      pause: pauseDays,
    });

  const isCapChanged = maxWeight !== limits.maxWeight;
  if (isCapChanged && maxWeight === undefined) remove.push(RULE_TYPE.maxWeight);
  if (isCapChanged && maxWeight !== undefined)
    set.push({ type: RULE_TYPE.maxWeight, limit: maxWeight });

  const isSplitChanged = split !== limits.split;
  if (isSplitChanged && !split) remove.push(RULE_TYPE.split);
  if (isSplitChanged && split) set.push({ type: RULE_TYPE.split, by: split });

  const isPickChanged = describePick(pick) !== describePick(limits.pick);
  if (isPickChanged && !pick) remove.push(RULE_TYPE.pickTop);
  if (isPickChanged && pick) set.push({ type: RULE_TYPE.pickTop, ...pick });

  return { set, remove, isChanged: set.length + remove.length > 0 };
}
