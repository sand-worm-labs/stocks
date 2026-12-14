import { SWAP_FEE_RATE } from "@/features/strategies/trading/trade.constants";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import { describeRule, type RuleSpec } from "@/features/strategies/rules/spec";
import {
  describePeriod,
  STANDARD_PERIOD_DAYS,
  STANDARD_REBALANCE_DAYS,
  type TestSettings,
} from "./test-settings";

// What a test was run with and who chose each thing, written by code so a report never says a person chose what they didn't

export type TestedRow = {
  label: string;
  value: string;
  by: "you" | "standard";
};

// What a run here knows beyond what was asked for: the days it actually tested and the choices the engine makes by itself
export type TestedRun = {
  from: string;
  to: string;
  isShortOfPeriod: boolean;
  lookback: number;
  warmUpDays: number;
  defaultPause: number;
  standardSlippage: number;
  // The latest days kept out of the test, when the person asked for that
  heldBack?: { days: number; from: string };
  // True when the plan is its stocks in equal parts already, so the market is all it can be set against
  isPlain?: boolean;
};

const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

// A cost is small enough that rounding to a whole percent would lose it
const formatCost = (fraction: number) =>
  `${Number((fraction * 100).toFixed(2))}%`;

function describePeriodRow(
  { periodDays, endDate }: TestSettings,
  run?: TestedRun
): TestedRow {
  const asked = describePeriod(periodDays ?? STANDARD_PERIOD_DAYS);
  const by = periodDays || endDate ? "you" : "standard";
  const until = endDate ? ` up to ${endDate}` : "";
  if (!run) return { label: "Period", value: `${asked}${until}`, by };

  const span = `${run.from} to ${run.to}`;
  const value = run.isShortOfPeriod
    ? `Short of ${asked}, as prices only go back so far: ${span}`
    : `${asked}: ${span}`;
  return { label: "Period", value, by };
}

// When it rebalances: on the person's buying days when the rules name them, else every so many trading days
function describeRebalance(
  rules: RuleSpec[],
  { rebalanceDays }: TestSettings
): TestedRow {
  const hasSchedule = rules.some(rule => rule.type === RULE_TYPE.schedule);
  if (hasSchedule)
    return { label: "Buying days", value: "On your schedule", by: "you" };
  return {
    label: "Rebalanced",
    value: `Every ${rebalanceDays ?? STANDARD_REBALANCE_DAYS} trading days`,
    by: rebalanceDays ? "you" : "standard",
  };
}

// How the money is split and which stocks are held, said when a rule says either
function describeMethods(rules: RuleSpec[], isListingStandard: boolean) {
  const split = rules.find(rule => rule.type === RULE_TYPE.split);
  const pick = rules.find(rule => rule.type === RULE_TYPE.pickTop);
  const rows: TestedRow[] = [];
  if (split)
    rows.push({ label: "Split", value: describeRule(split), by: "you" });
  else if (isListingStandard)
    rows.push({ label: "Split", value: "Equal parts", by: "standard" });
  if (pick)
    rows.push({ label: "Stocks held", value: describeRule(pick), by: "you" });
  return rows;
}

// The trading cost is the swap fee, which is what it is, and an allowance for slippage that the person can change
function describeCost(slippage: number, by: TestedRow["by"]): TestedRow {
  return {
    label: "Trading cost",
    value: `${formatCost(SWAP_FEE_RATE + slippage)} of each trade`,
    by,
  };
}

/// The settings a person has a say in
export function describeAsked(
  rules: RuleSpec[],
  settings: TestSettings = {},
  run?: TestedRun
): TestedRow[] {
  const stop = rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const cap = rules.find(rule => rule.type === RULE_TYPE.maxWeight);
  const rows: TestedRow[] = [
    describePeriodRow(settings, run),
    stop
      ? {
          label: "Loss limit",
          value: `Everything is sold ${formatPercent(stop.limit)} below the highest value`,
          by: "you",
        }
      : {
          label: "Loss limit",
          value: "None set, so nothing is sold for a fall",
          by: "standard",
        },
    cap
      ? {
          label: "Most in one stock",
          value: formatPercent(cap.limit),
          by: "you",
        }
      : { label: "Most in one stock", value: "No limit", by: "standard" },
  ];
  rows.push(...describeMethods(rules, Boolean(run)));
  // With no run here to say what the engine did, only what was asked for is listed
  if (run) return rows;
  const { rebalanceDays, slippage, holdBack } = settings;
  if (holdBack)
    rows.push({
      label: "Unseen",
      value: "The latest part of the period, not looked at",
      by: "you",
    });
  if (rebalanceDays) rows.push(describeRebalance(rules, settings));
  if (slippage !== undefined) rows.push(describeCost(slippage, "you"));
  return rows;
}

function describeWarmUp({ lookback, warmUpDays }: TestedRun): TestedRow[] {
  if (!lookback) return [];
  const value =
    warmUpDays < lookback
      ? `Your rules look back ${lookback} trading days and only ${warmUpDays} came before the test, so some couldn't act at first`
      : `${warmUpDays} trading days of earlier prices, for rules that look back`;
  return [{ label: "Warm-up", value, by: "standard" }];
}

function describeUnseen({ heldBack }: TestedRun): TestedRow[] {
  if (!heldBack) return [];
  const value = `The latest ${heldBack.days} trading days, from ${heldBack.from}, not looked at`;
  return [{ label: "Unseen", value, by: "you" }];
}

/// Everything a run made here was given, the person's choices first
export function describeRun(
  rules: RuleSpec[],
  settings: TestSettings = {},
  run: TestedRun
): TestedRow[] {
  const stop = rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const { slippage } = settings;
  const pause: TestedRow[] = stop
    ? [
        {
          label: "After the loss limit",
          value: `Waits ${stop.pause ?? run.defaultPause} trading days before buying again`,
          by: stop.pause ? "you" : "standard",
        },
      ]
    : [];
  return [
    ...describeAsked(rules, settings, run),
    ...pause,
    describeRebalance(rules, settings),
    describeCost(
      slippage ?? run.standardSlippage,
      slippage === undefined ? "standard" : "you"
    ),
    {
      label: "Compared with",
      value: run.isPlain
        ? "The S&P 500 (SPY)"
        : "The S&P 500 (SPY) and the same stocks in equal parts",
      by: "standard",
    },
    ...describeUnseen(run),
    ...describeWarmUp(run),
  ];
}
