import type { Order } from "@/features/research/types/report.types";
import { listSymbols } from "@/features/strategies/language/evaluate";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

import type { Design, Market } from "./pipeline.types";

// What a purchase of a design buys: its stocks in equal parts, none past the most the rules allow in one. Nothing is tested to work it out.
export function buildBuyOrders(
  { rules, strategy, budget }: Design,
  market: Market
): Order[] {
  const capped = rules.find(rule => rule.type === RULE_TYPE.maxWeight);
  const maxShare = capped && "limit" in capped ? capped.limit : 1;
  const chosen = listSymbols(strategy.root).flatMap(
    symbol =>
      market.stocks.find(stock => stock.symbol === symbol && stock.price) ?? []
  );
  const share = Math.min(1 / chosen.length, maxShare);
  return chosen.map(({ symbol, price = 1, liquidity = 1 }) => {
    const spend = budget * share;
    return {
      symbol,
      spend,
      receive: spend / price,
      impact: Math.min(spend / liquidity, 0.05),
    };
  });
}
