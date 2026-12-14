import { z } from "zod";

import { RULE_TYPE } from "@/constants/rules";

// The rules that say which of a strategy's stocks to hold and how much goes in each, as the API keeps them
// (apps/api/src/features/strategies/rules/method-rules.ts), in the words this app says them in

export type Ranking =
  | "momentum"
  | "trend"
  | "volatility"
  | "quality"
  | "value"
  | "score";

// How much price, business and value each count in a ranking by the scorecard. One that isn't named counts once.
export type RankingWeights = {
  price?: number;
  business?: number;
  value?: number;
};

type PickRule = {
  type: typeof RULE_TYPE.pickTop;
  by: Ranking;
  count: number;
  weights?: RankingWeights;
};

export type MethodRule =
  | { type: typeof RULE_TYPE.split; by: "volatility" }
  | PickRule;

const weight = z.number().int().min(0).max(2).optional();

export const methodRuleSchemas = [
  z
    .object({
      type: z.literal(RULE_TYPE.split),
      by: z.literal("volatility"),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.pickTop),
      by: z.enum([
        "momentum",
        "trend",
        "volatility",
        "quality",
        "value",
        "score",
      ]),
      count: z.number().int().min(1).max(12),
      weights: z
        .object({ price: weight, business: weight, value: weight })
        .strict()
        .optional(),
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

/// Whether a ranking reads companies' filed accounts, and not only prices
export const readsAccounts = ({
  by,
  weights = {},
}: {
  by: Ranking;
  weights?: RankingWeights;
}) => {
  if (by !== "score") return by === "quality" || by === "value";
  return weights.business !== 0 || weights.value !== 0;
};

function describeRead(rule: PickRule) {
  if (!readsAccounts(rule)) return "the prices up to then";
  if (rule.by !== "score")
    return "what each company had filed by then. A stock with no accounts to read is never picked";
  return "the prices and what each company had filed by then. A stock with no accounts to read is marked on its price alone";
}

const describeCount = (count: number) =>
  count === 1 ? "1 stock" : `${count} stocks`;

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
