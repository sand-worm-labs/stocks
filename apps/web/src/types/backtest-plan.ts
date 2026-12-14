// What a backtest would run with, as the API says it (`GET /strategies/:id/test-plan`)
import type { Ranking, RankingWeights } from "@/lib/rules/method-words";

export type RankPick = {
  by: Ranking;
  count: number;
  // For a ranking by the scorecard
  weights?: RankingWeights;
};

export type TestSettings = {
  periodDays?: number;
  endDate?: string;
  rebalanceDays?: number;
  // A fraction
  slippage?: number;
  // Keeps the latest part of the period out of the test
  holdBack?: boolean;
};

export type TestPlan = {
  // "first" confirms the rules as it runs; "again" reruns a finished backtest. Missing when neither can be done now.
  mode?: "first" | "again";
  settings: TestSettings;
  standard: {
    periodDays: number;
    rebalanceDays: number;
    slippage: number;
    pauseDays: number;
  };
  swapFee: number;
  limits: {
    lossLimit?: number;
    pauseDays?: number;
    maxWeight?: number;
    split?: "volatility";
    pick?: RankPick;
  };
  stocks: string[];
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

// What the card holds as it is filled in: the test's settings, and the rules that can be set from it. Missing means the standard one.
export type TestChoices = {
  settings: TestSettings;
  lossLimit?: number;
  pauseDays?: number;
  maxWeight?: number;
  split?: "volatility";
  pick?: RankPick;
};
