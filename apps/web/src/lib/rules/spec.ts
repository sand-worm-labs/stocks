import { z } from "zod";

import {
  CONDITION_MODE,
  RULE_KIND,
  RULE_STATE,
  RULE_TYPE,
} from "@/constants/rules";
import { formatCompactUsd, formatPercent } from "@/lib/format";
import { describeCondition } from "@/lib/strategy/describe";
import { describeRuleCondition } from "@/lib/strategy/explain";
import { conditionSchema } from "@/lib/strategy/schema";
import type { Stock } from "@/types/markets";
import type { Portfolio } from "@/types/portfolios";
import type { Rule } from "@/types/rules";
import type { Condition } from "@/types/strategy";

import {
  describeMethodRule,
  explainMethodRule,
  isMethodRule,
  type MethodRule,
  methodRuleSchemas,
} from "./method-words";
import { readRules, type RuleReading } from "./readings";
import {
  describeTradeRule,
  explainTradeRule,
  isTradeRule,
  type TradeRule,
} from "./trade-words";
import { describeDays, type TradingDays } from "./trading-days";

export type RuleSpec =
  | { type: typeof RULE_TYPE.budget; amount: number }
  // The most of the portfolio one stock may be, as a fraction
  | { type: typeof RULE_TYPE.maxWeight; limit: number }
  // The least that a stock's pool must hold, in dollars
  | { type: typeof RULE_TYPE.minLiquidity; amount: number }
  | { type: typeof RULE_TYPE.approval }
  // Sell a stock that has fallen this far, as a fraction, below what was paid for it
  | { type: typeof RULE_TYPE.stopLoss; limit: number }
  // Sell a stock that has risen this far, as a fraction, above what was paid for it
  | { type: typeof RULE_TYPE.takeProfit; limit: number }
  // Sell everything once the whole strategy has fallen this far, as a fraction, from its high, then stay in cash for `pause` trading
  // days. It is watched on the portfolio, apart from trades, and never holds a trade back.
  | { type: typeof RULE_TYPE.portfolioStop; limit: number; pause?: number }
  | {
      type: typeof RULE_TYPE.condition;
      mode: typeof CONDITION_MODE.never | typeof CONDITION_MODE.only;
      condition: Condition;
    }
  // Buy only on these days: every Monday, once a month, once a year. It never holds a sale back.
  | TradingDays
  | TradeRule
  | MethodRule;

const ruleSchema: z.ZodType<RuleSpec> = z.union([
  ...methodRuleSchemas,
  z
    .object({
      type: z.literal(RULE_TYPE.budget),
      amount: z.number().positive(),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.maxWeight),
      limit: z.number().gt(0).max(1),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.minLiquidity),
      amount: z.number().positive(),
    })
    .strict(),
  z.object({ type: z.literal(RULE_TYPE.approval) }).strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.stopLoss),
      limit: z.number().gt(0).max(1),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.takeProfit),
      limit: z.number().gt(0).max(10),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.portfolioStop),
      limit: z.number().gt(0).max(1),
      pause: z.number().int().min(1).max(252).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.condition),
      mode: z.enum([CONDITION_MODE.never, CONDITION_MODE.only]),
      condition: conditionSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.schedule),
      every: z.enum(["day", "week", "month", "quarter", "year"]),
      interval: z.number().int().min(1).max(52).optional(),
      weekdays: z
        .array(z.number().int().min(1).max(7))
        .min(1)
        .max(7)
        .optional(),
      day: z.number().int().min(1).max(31).optional(),
      month: z.number().int().min(1).max(12).optional(),
      from: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    })
    .strict()
    .refine(({ every, weekdays }) => every !== "week" || weekdays, {
      message: "A weekly rule needs its weekdays",
      path: ["weekdays"],
    })
    .refine(
      ({ every, day }) => (every !== "month" && every !== "quarter") || day,
      { message: "This rule needs a day of the month", path: ["day"] }
    )
    .refine(({ every, day, month }) => every !== "year" || (day && month), {
      message: "A yearly rule needs a month and a day",
      path: ["month"],
    })
    .refine(({ interval, from }) => (interval ?? 1) === 1 || from, {
      message: "Counting every second one or more needs a date to count from",
      path: ["from"],
    }),
]);

export const rulesSchema = z.array(ruleSchema).max(20);

export function describeRule(spec: RuleSpec) {
  if (isTradeRule(spec)) return describeTradeRule(spec);
  if (isMethodRule(spec)) return describeMethodRule(spec);
  switch (spec.type) {
    case RULE_TYPE.budget:
      return `Budget ${spec.amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} USDC`;
    case RULE_TYPE.maxWeight:
      return `Max ${formatPercent(spec.limit)} in any one stock`;
    case RULE_TYPE.minLiquidity:
      return `Liquidity ≥ ${formatCompactUsd(spec.amount)} on Base`;
    case RULE_TYPE.approval:
      return "Ask before buying";
    case RULE_TYPE.stopLoss:
      return `Stop-loss ${formatPercent(spec.limit)}`;
    case RULE_TYPE.takeProfit:
      return `Take profit ${formatPercent(spec.limit)}`;
    case RULE_TYPE.portfolioStop:
      return `Portfolio stop ${formatPercent(spec.limit)}`;
    case RULE_TYPE.condition:
      return `${spec.mode === CONDITION_MODE.never ? "No trading" : "Trade"} while ${describeCondition(spec.condition)}`;
    case RULE_TYPE.schedule:
      return `Buy ${describeDays(spec)}`;
  }
}

const DEFAULT_PAUSE = 63;
const pauseWords = (days: number) => {
  const months = Math.round(days / 21);
  return months >= 1
    ? `${months} ${months === 1 ? "month" : "months"}`
    : `${days} ${days === 1 ? "day" : "days"}`;
};

export function explainRule(spec: RuleSpec): {
  lead: "Never" | "Only" | "Always";
  text: string;
} {
  if (isTradeRule(spec)) return explainTradeRule(spec);
  if (isMethodRule(spec)) return explainMethodRule(spec);
  switch (spec.type) {
    case RULE_TYPE.budget:
      return {
        lead: "Never",
        text: `put more than ${spec.amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} USDC into this strategy.`,
      };
    case RULE_TYPE.maxWeight:
      return {
        lead: "Never",
        text: `let one stock be more than ${formatPercent(spec.limit)} of the strategy, so one bad pick can't sink it.`,
      };
    case RULE_TYPE.minLiquidity:
      return {
        lead: "Only",
        text: `trade stocks whose pool holds at least ${formatCompactUsd(spec.amount)}, so you can always get out.`,
      };
    case RULE_TYPE.approval:
      return {
        lead: "Always",
        text: "wait for your OK before buying or selling.",
      };
    case RULE_TYPE.stopLoss:
      return {
        lead: "Always",
        text: `sell a stock that falls ${formatPercent(spec.limit)} below what you paid for it.`,
      };
    case RULE_TYPE.takeProfit:
      return {
        lead: "Always",
        text: `sell a stock once it is up ${formatPercent(spec.limit)} on what you paid for it.`,
      };
    case RULE_TYPE.portfolioStop:
      return {
        lead: "Always",
        text: `sell everything if the strategy falls ${formatPercent(spec.limit)} from its high, then stay in cash for ${pauseWords(spec.pause ?? DEFAULT_PAUSE)}.`,
      };
    case RULE_TYPE.condition:
      return {
        lead: spec.mode === CONDITION_MODE.never ? "Never" : "Only",
        text: `trade while ${describeRuleCondition(spec.condition)}.`,
      };
    case RULE_TYPE.schedule:
      return {
        lead: "Only",
        text: `buy ${describeDays(spec)} (New York time). Selling is never held back.`,
      };
  }
}

export function toRule(spec: RuleSpec, id: number): Rule {
  const label = describeRule(spec);
  if (isTradeRule(spec))
    return {
      id,
      label,
      kind: spec.type,
      trade: spec,
      state: RULE_STATE.holds,
    };
  if (isMethodRule(spec))
    return {
      id,
      label,
      kind: spec.type,
      method: spec,
      state: RULE_STATE.holds,
    };
  switch (spec.type) {
    case RULE_TYPE.budget:
      return {
        id,
        label,
        kind: RULE_KIND.budget,
        limit: spec.amount,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.maxWeight:
      return {
        id,
        label,
        kind: RULE_KIND.maxWeight,
        limit: spec.limit,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.minLiquidity:
      return {
        id,
        label,
        kind: RULE_KIND.liquidity,
        limit: spec.amount,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.approval:
      return { id, label, kind: RULE_KIND.approval, state: RULE_STATE.holds };
    case RULE_TYPE.stopLoss:
      return {
        id,
        label,
        kind: RULE_KIND.stopLoss,
        limit: spec.limit,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.takeProfit:
      return {
        id,
        label,
        kind: RULE_KIND.takeProfit,
        limit: spec.limit,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.portfolioStop:
      return {
        id,
        label,
        kind: RULE_KIND.portfolioStop,
        limit: spec.limit,
        pause: spec.pause,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.condition:
      return {
        id,
        label,
        kind: RULE_KIND.condition,
        mode: spec.mode,
        condition: spec.condition,
        state: RULE_STATE.holds,
      };
    case RULE_TYPE.schedule:
      return {
        id,
        label,
        kind: RULE_KIND.schedule,
        schedule: spec,
        state: RULE_STATE.holds,
      };
  }
}

export function toSpec({
  kind,
  limit,
  pause,
  mode,
  condition,
  schedule,
  trade,
  method,
}: Rule): RuleSpec | undefined {
  if (trade) return trade;
  if (method) return method;
  if (kind === RULE_KIND.budget && limit)
    return { type: RULE_TYPE.budget, amount: limit };
  if (kind === RULE_KIND.maxWeight && limit)
    return { type: RULE_TYPE.maxWeight, limit };
  if (kind === RULE_KIND.liquidity && limit)
    return { type: RULE_TYPE.minLiquidity, amount: limit };
  if (kind === RULE_KIND.approval) return { type: RULE_TYPE.approval };
  if (kind === RULE_KIND.stopLoss && limit)
    return { type: RULE_TYPE.stopLoss, limit };
  if (kind === RULE_KIND.takeProfit && limit)
    return { type: RULE_TYPE.takeProfit, limit };
  if (kind === RULE_KIND.portfolioStop && limit)
    return {
      type: RULE_TYPE.portfolioStop,
      limit,
      ...(pause ? { pause } : {}),
    };
  if (kind === RULE_KIND.condition && mode && condition)
    return { type: RULE_TYPE.condition, mode, condition };
  if (kind === RULE_KIND.schedule) return schedule;
  return undefined;
}

export function checkRules(
  portfolio: Portfolio,
  specs: RuleSpec[],
  stocks: Pick<Stock, "symbol" | "liquidity" | "series">[]
): RuleReading[] {
  return readRules(
    portfolio,
    specs.map((spec, i) => toRule(spec, i + 1)),
    stocks
  ).map(reading => ({
    ...reading,
    rule: {
      ...reading.rule,
      state:
        reading.broken ||
        (reading.closeness !== undefined && reading.closeness > 1)
          ? RULE_STATE.broken
          : RULE_STATE.holds,
    },
  }));
}
