import { SWAP_FEE_RATE } from "@/features/strategies/trading/trade.constants";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import {
  describePeriod,
  STANDARD_PERIOD_DAYS,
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
  slippage: number;
};

const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

function describePeriodRow(
  { periodDays }: TestSettings,
  run?: TestedRun
): TestedRow {
  const asked = describePeriod(periodDays ?? STANDARD_PERIOD_DAYS);
  const by = periodDays ? "you" : "standard";
  if (!run) return { label: "Period", value: asked, by };

  const span = `${run.from} to ${run.to}`;
  const value = run.isShortOfPeriod
    ? `Short of ${asked}, as prices only go back so far: ${span}`
    : `${asked}: ${span}`;
  return { label: "Period", value, by };
}

/// The settings a person has a say in
export function describeAsked(
  rules: RuleSpec[],
  settings: TestSettings = {},
  run?: TestedRun
): TestedRow[] {
  const stop = rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const cap = rules.find(rule => rule.type === RULE_TYPE.maxWeight);
  return [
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
}

function describeWarmUp({ lookback, warmUpDays }: TestedRun): TestedRow[] {
  if (!lookback) return [];
  const value =
    warmUpDays < lookback
      ? `Your rules look back ${lookback} trading days and only ${warmUpDays} came before the test, so some couldn't act at first`
      : `${warmUpDays} trading days of earlier prices, for rules that look back`;
  return [{ label: "Warm-up", value, by: "standard" }];
}

/// Everything a run made here was given, the person's choices first
export function describeRun(
  rules: RuleSpec[],
  settings: TestSettings | undefined,
  run: TestedRun
): TestedRow[] {
  const stop = rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const schedule = rules.find(rule => rule.type === RULE_TYPE.schedule);
  const cost = ((SWAP_FEE_RATE + run.slippage) * 100).toFixed(1);
  const pause: TestedRow[] = stop
    ? [
        {
          label: "After the loss limit",
          value: `Waits ${stop.pause ?? run.defaultPause} trading days before buying again`,
          by: "standard",
        },
      ]
    : [];
  return [
    ...describeAsked(rules, settings, run),
    ...pause,
    schedule
      ? { label: "Buying days", value: "On your schedule", by: "you" }
      : {
          label: "Rebalanced",
          value: "Every 21 trading days",
          by: "standard",
        },
    { label: "Trading cost", value: `${cost}% of each trade`, by: "standard" },
    { label: "Compared with", value: "The S&P 500 (SPY)", by: "standard" },
    ...describeWarmUp(run),
  ];
}
