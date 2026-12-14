import { z } from "zod";

import type { TestablePart } from "@/features/scorecard/scales";

import { RULE_TYPE } from "./rules.constants";

// The rules that say which of a strategy's stocks to hold and how much of the money goes in each, worked out from their past prices or
// their companies' filed accounts at every rebalance. Without them a strategy holds all its stocks in equal parts.

export const RANKING = {
  momentum: "momentum",
  trend: "trend",
  volatility: "volatility",
  quality: "quality",
  value: "value",
  // The scorecard's marks for price, business and value together
  score: "score",
} as const;

export type Ranking = (typeof RANKING)[keyof typeof RANKING];

export const SPLIT_BY = { volatility: "volatility" } as const;

export type MethodRule =
  // More of the money in what swings less
  | { type: typeof RULE_TYPE.split; by: typeof SPLIT_BY.volatility }
  // Hold only the `count` stocks that rank best
  | {
      type: typeof RULE_TYPE.pickTop;
      by: Ranking;
      count: number;
      // For a ranking by score: how much each part counts. One that isn't named counts once.
      weights?: RankingWeights;
    };

export type RankingWeights = Partial<Record<TestablePart, number>>;

const weight = z.number().int().min(0).max(2).optional();

const rankingWeightsSchema = z
  .object({ price: weight, business: weight, value: weight })
  .strict()
  .refine(
    ({ price, business, value }) =>
      [price, business, value].some(one => one !== 0),
    "At least one part has to count"
  );

export const methodRuleSchemas = [
  z
    .object({
      type: z.literal(RULE_TYPE.split),
      by: z.literal(SPLIT_BY.volatility),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.pickTop),
      by: z.enum([
        RANKING.momentum,
        RANKING.trend,
        RANKING.volatility,
        RANKING.quality,
        RANKING.value,
        RANKING.score,
      ]),
      count: z.number().int().min(1).max(12),
      weights: rankingWeightsSchema.optional(),
    })
    .strict(),
] as const;

export const isMethodRule = (spec: { type: string }): spec is MethodRule =>
  spec.type === RULE_TYPE.split || spec.type === RULE_TYPE.pickTop;

const BEST_BY: Record<Ranking, string> = {
  momentum: "best by 12-month return",
  trend: "furthest above their 200-day average",
  volatility: "calmest",
  quality: "most profitable for their size",
  value: "cheapest for what they earn",
  score: "highest on the scorecard",
};

export type PickRule = Extract<MethodRule, { type: typeof RULE_TYPE.pickTop }>;

/// How much each part of the scorecard counts in a ranking by it
export const rankingWeights = ({ weights }: Pick<PickRule, "weights">) => ({
  price: weights?.price ?? 1,
  business: weights?.business ?? 1,
  value: weights?.value ?? 1,
});

/// Whether a ranking reads companies' filed accounts, and not only prices
export function readsAccounts(rule: Pick<PickRule, "by" | "weights">) {
  if (rule.by !== RANKING.score)
    return rule.by === RANKING.quality || rule.by === RANKING.value;
  const { business, value } = rankingWeights(rule);
  return business > 0 || value > 0;
}

const describeCount = (count: number) =>
  count === 1 ? "1 stock" : `${count} stocks`;

function describeRead(rule: PickRule) {
  if (!readsAccounts(rule)) return "the prices up to then";
  if (rule.by !== RANKING.score)
    return "what each company had filed by then. A stock with no accounts to read is never picked";
  return "the prices and what each company had filed by then. A stock with no accounts to read is marked on its price alone";
}

export function describeMethodRule(rule: MethodRule) {
  if (rule.type === RULE_TYPE.split) return "Less in what swings more";
  return `Hold the ${describeCount(rule.count)} ${BEST_BY[rule.by]}`;
}

export function explainMethodRule(rule: MethodRule): {
  lead: "Always";
  text: string;
} {
  if (rule.type === RULE_TYPE.split)
    return {
      lead: "Always",
      text: "put more of the money in the stocks that swing less, and less in the ones that swing more, measured at each rebalance.",
    };
  const read = describeRead(rule);
  return {
    lead: "Always",
    text: `hold only the ${describeCount(rule.count)} ${BEST_BY[rule.by]}, ranked again at each rebalance from ${read}.`,
  };
}
