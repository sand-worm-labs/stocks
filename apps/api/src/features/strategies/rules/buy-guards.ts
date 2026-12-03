import { formatPercent } from "@/common/utils/format";
import {
  conditionNow,
  fallFromHigh,
  type Series,
} from "@/features/strategies/rules/price-series";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { describeTradeRule } from "@/features/strategies/rules/trade-rules";

export type Purchase = {
  // The USDC this buy puts in
  amount: number;
  // What the stocks already held cost
  invested: number;
  // Each stock being bought, at the price of the market it is bought in
  legs: { symbol: string; price: number }[];
};

// Rules that can't be checked without price history
export const needsHistory = (rules: RuleSpec[]) =>
  rules.some(
    ({ type }) => type === RULE_TYPE.buyDip || type === RULE_TYPE.buyWhen
  );

// Why one rule refuses this buy, or nothing when it allows it. A rule that can't be checked refuses: letting the buy through would break
// it without anyone knowing.
function reasonOf(rule: RuleSpec, purchase: Purchase, stocks: Series[]) {
  const { amount, invested, legs } = purchase;
  switch (rule.type) {
    case RULE_TYPE.maxPerBuy:
      if (amount <= rule.amount) return undefined;
      return describeTradeRule(rule);
    case RULE_TYPE.maxInvested:
      if (invested + amount <= rule.amount + 0.005) return undefined;
      return `${describeTradeRule(rule)}, and ${invested.toFixed(2)} USDC already is`;
    case RULE_TYPE.limitBuy: {
      const leg = legs.find(({ symbol }) => symbol === rule.symbol);
      if (!leg || leg.price <= rule.price) return undefined;
      return `${describeTradeRule(rule)}, and it is ${leg.price.toFixed(2)} now`;
    }
    case RULE_TYPE.buyDip: {
      const early = legs.find(({ symbol }) => {
        const fall = fallFromHigh(symbol, rule.days, stocks);
        return fall === undefined || fall < rule.fall;
      });
      if (!early) return undefined;
      const fall = fallFromHigh(early.symbol, rule.days, stocks);
      const now =
        fall === undefined
          ? "has no price history to check"
          : `is ${formatPercent(fall)} below it`;
      return `${describeTradeRule(rule)}, and ${early.symbol} ${now}`;
    }
    case RULE_TYPE.buyWhen: {
      const isMet = conditionNow(rule.condition, stocks);
      if (isMet) return undefined;
      const now = isMet === undefined ? "can't be checked" : "isn't true";
      return `${describeTradeRule(rule)}, which ${now} right now`;
    }
    default:
      return undefined;
  }
}

// Why the strategy's rules don't let it make this buy, in words for the person, or nothing when they do
export function buyRefusal(
  rules: RuleSpec[],
  purchase: Purchase,
  stocks: Series[]
) {
  for (const rule of rules) {
    const reason = reasonOf(rule, purchase, stocks);
    if (reason) return `Your rule doesn't allow this buy: ${reason}`;
  }
  return undefined;
}
