import { RANKING_CAVEAT } from "@/features/playbook/playbook";
import { shareOf, type GetDailyPrices } from "@/features/research/prices";
import type {
  Ranking,
  RankingWeights,
} from "@/features/strategies/rules/method-rules";
import { listSymbols } from "@/features/strategies/language/evaluate";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import { SWAP_FEE_RATE } from "@/features/strategies/trading/trade.constants";
import { withIdeaPeriod } from "@/features/strategies/brief/backtest-period";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { SLIPPAGE } from "./sandworm/report";
import {
  STANDARD_PERIOD_DAYS,
  STANDARD_REBALANCE_DAYS,
  type TestSettings,
} from "./test-settings";
import { cutToPeriod } from "./test-window";

// What a backtest of a strategy would run with, and the reason behind each setting, so a person can decide without knowing the theory
// and change anything when they do. The reasons are written by code from the strategy's own rules and prices, never by a model.

export const STANDARD_PAUSE_DAYS = 63;

export type TestPlan = {
  // "first" confirms the rules as it runs; "again" reruns a finished backtest. Missing when neither can be done now.
  mode?: "first" | "again";
  // What the person chose for the run before, to start from
  settings: TestSettings;
  standard: {
    periodDays: number;
    rebalanceDays: number;
    slippage: number;
    pauseDays: number;
  };
  swapFee: number;
  // The rules a person can set from the same place
  limits: {
    lossLimit?: number;
    pauseDays?: number;
    maxWeight?: number;
    split?: "volatility";
    pick?: { by: Ranking; count: number; weights?: RankingWeights };
  };
  // Its stocks, which says how many a ranking could hold
  stocks: string[];
  // True when the rules name the buying days, which leaves no rebalancing to choose
  hasSchedule: boolean;
  why: {
    period: string;
    shortPeriod: string;
    lossLimit: string;
    maxWeight: string;
    rebalance: string;
    cost: string;
    pause: string;
    split: string;
    pick: string;
    holdBack: string;
  };
};

const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

function findMode({ status, stage, research }: StrategyRecord) {
  if (status !== "draft") return undefined;
  if (stage === "rules") return "first";
  if (stage !== "ready") return undefined;
  return research ? "again" : "first";
}

// The deepest fall of the stocks held in equal parts, with no rebalancing: a plain measure of how far they have dropped together
function worstFallOf(closes: Record<string, number[]>) {
  const series = Object.values(closes);
  const days = series[0]?.length ?? 0;
  let peak = 0;
  let worst = 0;
  for (let day = 0; day < days; day++) {
    const growth = series.map(prices => prices[day]! / prices[0]!);
    const value = growth.reduce((sum, each) => sum + each, 0) / series.length;
    peak = Math.max(peak, value);
    worst = Math.min(worst, value / peak - 1);
  }
  return Math.abs(worst);
}

// The stocks' worst fall over the standard period, or nothing when their prices can't be had. The plan is still worth showing without it.
async function readWorstFall(symbols: string[], getPrices: GetDailyPrices) {
  if (!symbols.length) return undefined;
  try {
    const prices = await getPrices([...new Set(symbols.map(shareOf))], 3);
    const { closes } = cutToPeriod(prices, STANDARD_PERIOD_DAYS, 0);
    return worstFallOf(closes);
  } catch {
    return undefined;
  }
}

function explainLossLimit(worstFall?: number) {
  if (worstFall === undefined)
    return "Optional. With none, nothing is sold for a fall, and the test shows how deep it went.";
  return `Optional. Held in equal parts, these stocks fell ${formatPercent(worstFall)} at their worst in the last 3 years, so a tighter limit would likely have sold.`;
}

function explainMaxWeight(stocks: number) {
  if (stocks <= 1)
    return "With one stock, any limit keeps the rest of the money in cash.";
  return `With ${stocks} stocks, equal parts are ${formatPercent(1 / stocks)} each. A limit under that keeps some money in cash.`;
}

export async function buildTestPlan(
  record: StrategyRecord,
  getPrices: GetDailyPrices
): Promise<TestPlan> {
  const stop = record.rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const cap = record.rules.find(rule => rule.type === RULE_TYPE.maxWeight);
  const hasSchedule = record.rules.some(
    rule => rule.type === RULE_TYPE.schedule
  );
  const split = record.rules.find(rule => rule.type === RULE_TYPE.split);
  const pick = record.rules.find(rule => rule.type === RULE_TYPE.pickTop);
  const symbols = listSymbols(record.strategy.root);
  const worstFall = await readWorstFall(symbols, getPrices);
  return {
    mode: findMode(record),
    settings: record.research?.settings ?? withIdeaPeriod(record.brief) ?? {},
    standard: {
      periodDays: STANDARD_PERIOD_DAYS,
      rebalanceDays: STANDARD_REBALANCE_DAYS,
      slippage: SLIPPAGE,
      pauseDays: STANDARD_PAUSE_DAYS,
    },
    swapFee: SWAP_FEE_RATE,
    limits: {
      lossLimit: stop?.limit,
      pauseDays: stop?.pause,
      maxWeight: cap?.limit,
      split: split?.by,
      pick: pick && {
        by: pick.by,
        count: pick.count,
        weights: pick.weights,
      },
    },
    stocks: symbols,
    hasSchedule,
    why: {
      period:
        "A longer test covers more kinds of market, so it tells you more.",
      shortPeriod:
        "Under a year shows how these stocks behaved, not whether the plan works.",
      lossLimit: explainLossLimit(worstFall),
      maxWeight: explainMaxWeight(symbols.length),
      rebalance: hasSchedule
        ? "Your rules say when to buy, so there is nothing to choose here."
        : "Monthly is the usual. Rebalancing more often pays the trading cost more often.",
      cost: `The swap fee is ${Number((SWAP_FEE_RATE * 100).toFixed(2))}%. The rest allows for the price moving as you trade.`,
      pause: "How long it stays in cash after the loss limit has sold.",
      split:
        "Equal parts is hard to beat without real forecasting. Less in what swings more evens out where the risk comes from.",
      pick: RANKING_CAVEAT,
      holdBack:
        "Choose your settings on the rest, then turn this off to see how they did on days you hadn't looked at.",
    },
  };
}
