import {
  conditionSchema,
  listSymbols,
  respellSymbols,
  type Condition,
} from "./condition";
import type { RuleInput } from "./design-events";

// The stocks a rule names, held to the ones on Base

const matchSymbol = (symbol: string) => (other: string) =>
  other.toLowerCase() === symbol.trim().toLowerCase();

export const hasStockReference = ({ symbol, condition }: RuleInput) =>
  Boolean(symbol || condition);

function listNamedSymbols(symbol?: string, condition?: Condition) {
  const inCondition = condition ? listSymbols(condition) : [];
  return symbol ? [symbol, ...inCondition] : inCondition;
}

/**
 * The rule with its tickers written as Base writes them, or what is wrong with them. A limit price on a stock the strategy doesn't hold would
 * never apply, so it has to be a chosen one; a condition may read any stock on Base.
 */
export function withBaseSymbols(
  rule: RuleInput,
  onBase: string[],
  chosen: string[]
): { rule: RuleInput } | { problem: string } {
  const condition = rule.condition
    ? conditionSchema.parse(rule.condition)
    : undefined;
  const named = listNamedSymbols(rule.symbol, condition);
  const unknown = named.filter(symbol => !onBase.some(matchSymbol(symbol)));
  if (unknown.length)
    return { problem: `These aren't on Base: ${unknown.join(", ")}.` };

  const toBaseSymbol = (symbol: string) =>
    onBase.find(matchSymbol(symbol)) ?? symbol;
  const symbol = rule.symbol ? toBaseSymbol(rule.symbol) : undefined;
  if (symbol && chosen.length && !chosen.includes(symbol))
    return { problem: `${symbol} isn't one of the chosen stocks.` };

  return {
    rule: {
      ...rule,
      ...(symbol ? { symbol } : {}),
      ...(condition
        ? { condition: respellSymbols(condition, toBaseSymbol) }
        : {}),
    },
  };
}
