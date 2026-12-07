import { RULE_TYPE } from "@/constants/rules";
import { formatPercent } from "@/lib/format";
import { describeCondition } from "@/lib/strategy/describe";
import { describeRuleCondition } from "@/lib/strategy/explain";
import type { Condition } from "@/types/strategy";

// The rules about one side of a trade, as the web app has to draw them. Whether one allows a buy, and whether a sale is due, is the API's
// to say (apps/api/src/features/strategies/rules): nothing here decides it. The labels are the API's `describeTradeRule`.
export type TradeRule =
  | { type: typeof RULE_TYPE.maxPerBuy; amount: number }
  | { type: typeof RULE_TYPE.maxInvested; amount: number }
  | { type: typeof RULE_TYPE.limitBuy; symbol: string; price: number }
  | { type: typeof RULE_TYPE.buyDip; fall: number; days: number }
  | { type: typeof RULE_TYPE.buyWhen; condition: Condition }
  | { type: typeof RULE_TYPE.trailingStop; limit: number }
  | { type: typeof RULE_TYPE.limitSell; symbol: string; price: number }
  | { type: typeof RULE_TYPE.minHold; days: number }
  | { type: typeof RULE_TYPE.sellBy; date: string }
  | { type: typeof RULE_TYPE.sellWhen; condition: Condition }
  | {
      type: typeof RULE_TYPE.sellOnFall;
      fall: number;
      days: number;
      share?: number;
    };

const TRADE_TYPES: string[] = [
  RULE_TYPE.maxPerBuy,
  RULE_TYPE.maxInvested,
  RULE_TYPE.limitBuy,
  RULE_TYPE.buyDip,
  RULE_TYPE.buyWhen,
  RULE_TYPE.trailingStop,
  RULE_TYPE.limitSell,
  RULE_TYPE.minHold,
  RULE_TYPE.sellBy,
  RULE_TYPE.sellWhen,
  RULE_TYPE.sellOnFall,
];

export const isTradeRule = (spec: { type: string }): spec is TradeRule =>
  TRADE_TYPES.includes(spec.type);

const formatUsdc = (value: number) =>
  `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC`;

// "all of a stock that falls 15% in 21 trading days"
function describeSaleOnFall({
  fall,
  days,
  share = 1,
}: Extract<TradeRule, { type: typeof RULE_TYPE.sellOnFall }>) {
  const much = share === 1 ? "all" : formatPercent(share);
  const over = `${days} trading ${days === 1 ? "day" : "days"}`;
  return `${much} of a stock that falls ${formatPercent(fall)} in ${over}`;
}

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
      return `Sell ${describeSaleOnFall(spec)}`;
  }
}

// A rule about selling is said as what the app does: it tells the person, and they sign the sale
export function explainTradeRule(spec: TradeRule): {
  lead: "Never" | "Only" | "Always";
  text: string;
} {
  switch (spec.type) {
    case RULE_TYPE.maxPerBuy:
      return {
        lead: "Never",
        text: `put more than ${formatUsdc(spec.amount)} into one buy.`,
      };
    case RULE_TYPE.maxInvested:
      return {
        lead: "Never",
        text: `have more than ${formatUsdc(spec.amount)} put in altogether.`,
      };
    case RULE_TYPE.limitBuy:
      return {
        lead: "Only",
        text: `buy ${spec.symbol} at ${formatUsdc(spec.price)} or less.`,
      };
    case RULE_TYPE.buyDip:
      return {
        lead: "Only",
        text: `buy a stock once it is ${formatPercent(spec.fall)} below its ${spec.days}-day high.`,
      };
    case RULE_TYPE.buyWhen:
      return {
        lead: "Only",
        text: `buy while ${describeRuleCondition(spec.condition)}.`,
      };
    case RULE_TYPE.trailingStop:
      return {
        lead: "Always",
        text: `tell you to sell a stock that falls ${formatPercent(spec.limit)} from its high since you bought it.`,
      };
    case RULE_TYPE.limitSell:
      return {
        lead: "Always",
        text: `tell you to sell ${spec.symbol} at ${formatUsdc(spec.price)} or more.`,
      };
    case RULE_TYPE.minHold:
      return {
        lead: "Always",
        text: `show how long you have held, against ${spec.days} days. It stops no sale.`,
      };
    case RULE_TYPE.sellBy:
      return { lead: "Always", text: `tell you to sell from ${spec.date}.` };
    case RULE_TYPE.sellWhen:
      return {
        lead: "Always",
        text: `tell you to sell when ${describeRuleCondition(spec.condition)}.`,
      };
    case RULE_TYPE.sellOnFall:
      return {
        lead: "Always",
        text: `tell you to sell ${describeSaleOnFall(spec)}.`,
      };
  }
}
