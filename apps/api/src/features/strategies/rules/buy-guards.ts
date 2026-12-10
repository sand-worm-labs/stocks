import { formatCompactUsd, formatPercent } from "@/common/utils/format";
import type { Stock } from "@/features/market/types/market.types";
import {
  checkConditionNow,
  computeFallFromHigh,
  listConditionSymbols,
  type Series,
} from "@/features/strategies/rules/price-series";
import {
  CONDITION_MODE,
  RULE_TYPE,
} from "@/features/strategies/rules/rules.constants";
import { describeRule, type RuleSpec } from "@/features/strategies/rules/spec";

// A stock as the market lists it, with what a rule may ask about it
export type Listed = Series & Pick<Stock, "liquidity" | "isTestOnly">;

export type Purchase = {
  // The USDC this buy puts in
  amount: number;
  // What the stocks already held cost
  invested: number;
  // Each stock being bought, at what one token of it would really cost: the pool's fee and the buy's own size included
  legs: { symbol: string; price: number }[];
};

const READS_THE_MARKET: RuleSpec["type"][] = [
  RULE_TYPE.buyDip,
  RULE_TYPE.buyWhen,
  RULE_TYPE.condition,
  RULE_TYPE.minLiquidity,
];

// Rules that can't be checked without the market's prices and pools
export const needsMarket = (rules: RuleSpec[]) =>
  rules.some(({ type }) => READS_THE_MARKET.includes(type));

// The stocks whose prices over time the rules need, beside those being traded: a condition may read another stock's, as a "buy while the
// S&P is above its average" rule does
export function listPricedSymbols(rules: RuleSpec[], traded: string[]) {
  const read = rules.flatMap(rule =>
    "condition" in rule ? listConditionSymbols(rule.condition) : []
  );
  return [...new Set([...traded, ...read])];
}

// The same stock, however a rule spells it
const isStock = (symbol: string, named: string) =>
  symbol.toLowerCase() === named.toLowerCase();

// The most one token of this stock may cost, from the strictest limit on it, or nothing when there is none
export function limitPriceOf(rules: RuleSpec[], symbol: string) {
  const limits = rules.flatMap(rule =>
    rule.type === RULE_TYPE.limitBuy && isStock(symbol, rule.symbol)
      ? [rule.price]
      : []
  );
  return limits.length ? Math.min(...limits) : undefined;
}

// What is already put in leaves no room for this much more
function findCapRefusal(rule: RuleSpec, cap: number, purchase: Purchase) {
  const { amount, invested } = purchase;
  if (invested + amount <= cap + 0.005) return undefined;
  return `${describeRule(rule)}, and ${invested.toFixed(2)} USDC already is`;
}

// A pool thinner than the floor, or one that couldn't be read
function findThinPoolRefusal(
  rule: RuleSpec,
  least: number,
  legs: Purchase["legs"],
  stocks: Listed[]
) {
  const findLiquidity = (symbol: string) =>
    stocks.find(stock => isStock(stock.symbol, symbol))?.liquidity;
  const thin = legs.find(({ symbol }) => (findLiquidity(symbol) ?? -1) < least);
  if (!thin) return undefined;
  const liquidity = findLiquidity(thin.symbol);
  const now =
    liquidity === undefined
      ? "couldn't be read"
      : `holds ${formatCompactUsd(liquidity)}`;
  return `${describeRule(rule)}, and ${thin.symbol}'s pool ${now}`;
}

// Why one rule refuses this buy, or nothing when it allows it. A rule that can't be checked refuses: letting the buy through would break
// it without anyone knowing.
function findRuleRefusal(rule: RuleSpec, purchase: Purchase, stocks: Listed[]) {
  const { amount, legs } = purchase;
  switch (rule.type) {
    case RULE_TYPE.budget:
    case RULE_TYPE.maxInvested:
      return findCapRefusal(rule, rule.amount, purchase);
    case RULE_TYPE.maxPerBuy:
      if (amount <= rule.amount) return undefined;
      return describeRule(rule);
    case RULE_TYPE.minLiquidity:
      return findThinPoolRefusal(rule, rule.amount, legs, stocks);
    case RULE_TYPE.limitBuy: {
      const leg = legs.find(({ symbol }) => isStock(symbol, rule.symbol));
      if (!leg || leg.price <= rule.price) return undefined;
      return `${describeRule(rule)}, and it is ${leg.price.toFixed(2)} now`;
    }
    case RULE_TYPE.condition: {
      const isMet = checkConditionNow(rule.condition, stocks);
      const isAllowed = isMet === (rule.mode === CONDITION_MODE.only);
      if (isAllowed) return undefined;
      const state = isMet ? "is true" : "isn't true";
      const now = isMet === undefined ? "can't be checked" : state;
      return `${describeRule(rule)}, which ${now} right now`;
    }
    case RULE_TYPE.buyDip: {
      const early = legs.find(({ symbol }) => {
        const fall = computeFallFromHigh(symbol, rule.days, stocks);
        return fall === undefined || fall < rule.fall;
      });
      if (!early) return undefined;
      const fall = computeFallFromHigh(early.symbol, rule.days, stocks);
      if (fall === undefined)
        return `${describeRule(rule)}, and ${early.symbol}'s recent prices couldn't be read to check it`;
      return `${describeRule(rule)}, and ${early.symbol} is ${formatPercent(fall)} below it`;
    }
    case RULE_TYPE.buyWhen: {
      const isMet = checkConditionNow(rule.condition, stocks);
      if (isMet) return undefined;
      const now = isMet === undefined ? "can't be checked" : "isn't true";
      return `${describeRule(rule)}, which ${now} right now`;
    }
    default:
      return undefined;
  }
}

// The stocks of this buy that have no pool on Base, which the person is told before test money goes into them
export function testOnlyOf({ legs }: Purchase, stocks: Listed[]) {
  const isTestOnly = (symbol: string) =>
    stocks.some(stock => isStock(stock.symbol, symbol) && stock.isTestOnly);
  return legs.map(({ symbol }) => symbol).filter(isTestOnly);
}

// Rules a buy can wait for: they read the market, and what they ask for may come true later
const WAITS_FOR: RuleSpec["type"][] = [
  RULE_TYPE.buyDip,
  RULE_TYPE.buyWhen,
  RULE_TYPE.condition,
];

export const isWaitingRule = ({ type }: RuleSpec) => WAITS_FOR.includes(type);

// Whether every reading the rule needs could be taken. One that can't is a gap in the prices, not the rule saying no.
function canRead(rule: RuleSpec, legs: Purchase["legs"], stocks: Listed[]) {
  if (rule.type === RULE_TYPE.buyDip)
    return legs.every(
      ({ symbol }) =>
        computeFallFromHigh(symbol, rule.days, stocks) !== undefined
    );
  if (rule.type === RULE_TYPE.buyWhen || rule.type === RULE_TYPE.condition)
    return checkConditionNow(rule.condition, stocks) !== undefined;
  return true;
}

// Why the rules a buy can wait for don't allow it now, or nothing when they allow it. Each is one the vault holds to, so the buy can always
// wait for it there.
export function findWaitingRefusal(
  rules: RuleSpec[],
  purchase: Purchase,
  stocks: Listed[]
) {
  for (const rule of rules.filter(isWaitingRule)) {
    const reason = findRuleRefusal(rule, purchase, stocks);
    if (!reason) continue;
    // Prices that couldn't be read aren't a "no" from the rule, so it isn't called one. The vault can wait all the same: it reads the
    // prices again on every look, and buys once they are there and the rule allows it.
    const prefix = canRead(rule, purchase.legs, stocks)
      ? "Your rule doesn't allow this buy yet"
      : "We couldn't check your rule just now";
    return { reason: `${prefix}: ${reason}`, canWait: true };
  }
  return undefined;
}

// Why the strategy's rules don't let it make this buy, in words for the person, or nothing when they do
export function findBuyRefusal(
  rules: RuleSpec[],
  purchase: Purchase,
  stocks: Listed[]
) {
  for (const rule of rules) {
    const reason = findRuleRefusal(rule, purchase, stocks);
    if (reason) return `Your rule doesn't allow this buy: ${reason}`;
  }
  return undefined;
}
