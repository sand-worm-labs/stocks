import { findBuyRefusal } from "@/features/strategies/rules/buy-guards";
import {
  checkConditionNow,
  computeFallOver,
  type Series,
} from "@/features/strategies/rules/price-series";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";

import { BUY_GATES } from "./vault-terms";

// What a vault can't work out for itself, because it needs days of prices: whether each stock may be bought, and whether a sale is due.
// The keeper posts these to the vault, which holds to them.
export type StockSignal = {
  symbol: string;
  canBuy: boolean;
  isSellDue: boolean;
  isFallDue: boolean;
};

const SIGNALLED: string[] = [
  ...BUY_GATES,
  RULE_TYPE.sellWhen,
  RULE_TYPE.sellOnFall,
];

export const needsSignals = (rules: RuleSpec[]) =>
  rules.some(({ type }) => SIGNALLED.includes(type));

// The same answer the app gives a buy from a wallet, so a vault and a wallet strategy are held to one meaning
function canBuy(rules: RuleSpec[], symbol: string, stocks: Series[]) {
  const gates = rules.filter(({ type }) => BUY_GATES.includes(type));
  const purchase = { amount: 0, invested: 0, legs: [{ symbol, price: 0 }] };
  // A condition reads only the prices, so the stocks need nothing else of what the market lists
  const listed = stocks.map(stock => ({ ...stock, liquidity: undefined }));
  const refusal = findBuyRefusal(gates, purchase, listed);
  return refusal === undefined;
}

function isSellDue(rules: RuleSpec[], stocks: Series[]) {
  return rules.some(
    rule =>
      rule.type === RULE_TYPE.sellWhen &&
      checkConditionNow(rule.condition, stocks) === true
  );
}

function isFallDue(rules: RuleSpec[], symbol: string, stocks: Series[]) {
  return rules.some(rule => {
    if (rule.type !== RULE_TYPE.sellOnFall) return false;
    const fall = computeFallOver(symbol, rule.days, stocks);
    return fall !== undefined && fall >= rule.fall;
  });
}

// A reading that can't be taken is never a yes: nothing is bought or sold on prices that aren't there
export function vaultSignals(
  rules: RuleSpec[],
  symbols: string[],
  stocks: Series[]
): StockSignal[] {
  const isSale = isSellDue(rules, stocks);
  return symbols.map(symbol => ({
    symbol,
    canBuy: canBuy(rules, symbol, stocks),
    isSellDue: isSale,
    isFallDue: isFallDue(rules, symbol, stocks),
  }));
}
