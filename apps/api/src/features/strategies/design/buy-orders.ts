import { findShares } from "@/features/playbook/shares";
import type { Order } from "@/features/research/types/report.types";
import { listSymbols } from "@/features/strategies/language/evaluate";

import type { Design, Market } from "./pipeline.types";

// What a purchase of a design buys: in each of its stocks the share its rules give it, equal parts unless they say otherwise. Nothing is
// tested to work it out. `shares` is given when the rules split or rank by past prices, which have to be read first.
export function buildBuyOrders(
  { rules, strategy, budget }: Design,
  market: Market,
  shares?: Map<string, number>
): Order[] {
  const onSale = listSymbols(strategy.root).flatMap(
    symbol =>
      market.stocks.find(stock => stock.symbol === symbol && stock.price) ?? []
  );
  const symbols = onSale.map(({ symbol }) => symbol);
  const wanted = shares ?? findShares(symbols, rules);
  return onSale.flatMap(({ symbol, price = 1, liquidity = 1 }) => {
    const share = wanted.get(symbol);
    if (share === undefined) return [];
    const spend = budget * share;
    return [
      {
        symbol,
        spend,
        receive: spend / price,
        impact: Math.min(spend / liquidity, 0.05),
      },
    ];
  });
}
