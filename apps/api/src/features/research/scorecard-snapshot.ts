import type { Measure } from "@/features/scorecard/scales";
import {
  DEFAULT_WEIGHTS,
  type Scorecard,
  type Weights,
} from "@/features/scorecard/score";
import {
  rankingWeights,
  RANKING,
} from "@/features/strategies/rules/method-rules";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";

// How a strategy's stocks marked on the day its test was run, kept with the report so it still shows what was seen then

export type ScoredStock = {
  symbol: string;
  name: string;
  scorecard: Scorecard;
  // What the marks were worked out from
  figures: Partial<Record<Measure, number>>;
};

export type ScoreStocks = (
  symbols: string[],
  weights: Weights
) => Promise<ScoredStock[]>;

export type ScorecardSnapshot = {
  asOf: string;
  weights: Weights;
  stocks: ScoredStock[];
};

// The person's own weights when their strategy ranks by the scorecard
function weightsOf(rules: RuleSpec[]): Weights {
  const pick = rules.find(rule => rule.type === RULE_TYPE.pickTop);
  if (pick?.type !== RULE_TYPE.pickTop || pick.by !== RANKING.score)
    return DEFAULT_WEIGHTS;
  return { ...DEFAULT_WEIGHTS, ...rankingWeights(pick) };
}

/// Nothing when the marks can't be had: they are an addition to a test, which stands without them
export async function takeSnapshot(
  symbols: string[],
  rules: RuleSpec[],
  score: ScoreStocks,
  day = new Date().toISOString().slice(0, 10)
): Promise<ScorecardSnapshot | undefined> {
  const weights = weightsOf(rules);
  try {
    const stocks = await score(symbols, weights);
    return stocks.length ? { asOf: day, weights, stocks } : undefined;
  } catch (error) {
    console.warn("No scorecard for this run:", error);
    return undefined;
  }
}
