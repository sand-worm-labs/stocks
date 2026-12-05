import { z } from "zod";

import { formatPercent } from "@/common/utils/format";
import { describeCondition } from "@/features/strategies/language/describe";
import { conditionSchema } from "@/features/strategies/language/schema";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { Condition } from "@/features/strategies/types/strategy.types";

// Rules about one side of a trade. A buy rule refuses a wallet buy. A sell rule never trades and never blocks: it says when to sell, and the
// person signs the sale. Prices are of one token, at the market the strategy trades in.
export type TradeRule =
  | { type: typeof RULE_TYPE.maxPerBuy; amount: number }
  // The most put in altogether, counting what the stocks held cost
  | { type: typeof RULE_TYPE.maxInvested; amount: number }
  | { type: typeof RULE_TYPE.limitBuy; symbol: string; price: number }
  // Buy a stock only once it is this far below its high of the last `days` trading days
  | { type: typeof RULE_TYPE.buyDip; fall: number; days: number }
  // Any condition over prices and indicators
  | { type: typeof RULE_TYPE.buyWhen; condition: Condition }
  // A fall from the highest price since the stock was bought
  | { type: typeof RULE_TYPE.trailingStop; limit: number }
  | { type: typeof RULE_TYPE.limitSell; symbol: string; price: number }
  | { type: typeof RULE_TYPE.minHold; days: number }
  | { type: typeof RULE_TYPE.sellBy; date: string }
  | { type: typeof RULE_TYPE.sellWhen; condition: Condition }
  // Sell a stock whose price is this far below what it was `days` trading days ago. `share` is how much of it to sell, all when left out.
  | {
      type: typeof RULE_TYPE.sellOnFall;
      fall: number;
      days: number;
      share?: number;
    };

const amount = z.number().positive();
const fraction = z.number().gt(0).max(1);
const symbol = z.string().min(1).max(32);
const days = z.number().int().min(1).max(1000);

export const tradeRuleSchemas = [
  z.object({ type: z.literal(RULE_TYPE.maxPerBuy), amount }).strict(),
  z.object({ type: z.literal(RULE_TYPE.maxInvested), amount }).strict(),
  z
    .object({ type: z.literal(RULE_TYPE.limitBuy), symbol, price: amount })
    .strict(),
  z
    .object({ type: z.literal(RULE_TYPE.buyDip), fall: fraction, days })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.buyWhen),
      condition: conditionSchema,
    })
    .strict(),
  z
    .object({ type: z.literal(RULE_TYPE.trailingStop), limit: fraction })
    .strict(),
  z
    .object({ type: z.literal(RULE_TYPE.limitSell), symbol, price: amount })
    .strict(),
  z.object({ type: z.literal(RULE_TYPE.minHold), days }).strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.sellBy),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.sellWhen),
      condition: conditionSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal(RULE_TYPE.sellOnFall),
      fall: fraction,
      days,
      share: fraction.optional(),
    })
    .strict(),
] as const;

const TRADE_RULE_TYPES: string[] = tradeRuleSchemas.map(
  schema => schema.shape.type.value
);

export const isTradeRule = (spec: { type: string }): spec is TradeRule =>
  TRADE_RULE_TYPES.includes(spec.type);

const formatUsdc = (value: number) =>
  `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC`;

// How much of a stock a sale is for, in words
export const shareToSell = (share = 1) =>
  share === 1 ? "all" : formatPercent(share);

export const formatTradingDays = (count: number) =>
  `${count} trading ${count === 1 ? "day" : "days"}`;

export function describeTradeRule(spec: TradeRule) {
  switch (spec.type) {
    case RULE_TYPE.maxPerBuy:
      return `Max ${formatUsdc(spec.amount)} per buy`;
    case RULE_TYPE.maxInvested:
      return `Max ${formatUsdc(spec.amount)} invested`;
    case RULE_TYPE.limitBuy:
      return `Buy ${spec.symbol} at ${formatUsdc(spec.price)} or less`;
    case RULE_TYPE.buyDip:
      return `Buy only ${formatPercent(spec.fall)} below the ${spec.days}-day high`;
    case RULE_TYPE.buyWhen:
      return `Buy only while ${describeCondition(spec.condition)}`;
    case RULE_TYPE.trailingStop:
      return `Trailing stop ${formatPercent(spec.limit)}`;
    case RULE_TYPE.limitSell:
      return `Sell ${spec.symbol} at ${formatUsdc(spec.price)} or more`;
    case RULE_TYPE.minHold:
      return `Hold at least ${spec.days} days`;
    case RULE_TYPE.sellBy:
      return `Sell by ${spec.date}`;
    case RULE_TYPE.sellWhen:
      return `Sell when ${describeCondition(spec.condition)}`;
    case RULE_TYPE.sellOnFall:
      return `Sell ${shareToSell(spec.share)} of a stock that falls ${formatPercent(spec.fall)} in ${formatTradingDays(spec.days)}`;
  }
}
