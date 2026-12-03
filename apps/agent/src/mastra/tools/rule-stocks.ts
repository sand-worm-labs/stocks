import { conditionSchema, respelled, symbolsIn } from "./condition";
import type { RuleInput } from "./design-events";

// The stocks a rule names, held to the ones on Base

const sameAs = (symbol: string) => (other: string) =>
  other.toLowerCase() === symbol.trim().toLowerCase();

export const namesStocks = ({ symbol, condition }: RuleInput) =>
  Boolean(symbol || condition);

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
  const named = [
    ...(rule.symbol ? [rule.symbol] : []),
    ...(condition ? symbolsIn(condition) : []),
  ];
  const unknown = named.filter(symbol => !onBase.some(sameAs(symbol)));
  if (unknown.length)
    return { problem: `These aren't on Base: ${unknown.join(", ")}.` };

  const spell = (symbol: string) => onBase.find(sameAs(symbol)) ?? symbol;
  const symbol = rule.symbol ? spell(rule.symbol) : undefined;
  if (symbol && chosen.length && !chosen.includes(symbol))
    return { problem: `${symbol} isn't one of the chosen stocks.` };

  return {
    rule: {
      ...rule,
      ...(symbol ? { symbol } : {}),
      ...(condition ? { condition: respelled(condition, spell) } : {}),
    },
  };
}
