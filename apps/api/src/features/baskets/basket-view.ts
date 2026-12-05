import { isBuyable } from "@/features/market/stock";
import type { Stock } from "@/features/market/types/market.types";

import type { Weighting } from "./basket.constants";
import type { Basket, BasketStock } from "./entities/basket.entity";

const TOP_STOCKS = 5;

// What each stock counts for before it is made a share of the whole
function scoreOf(
  { weight }: BasketStock,
  stock: Stock | undefined,
  weighting: Weighting
) {
  if (weighting === "equal") return 1;
  if (weighting === "custom") return weight ?? 0;
  return stock?.liquidity ?? 0;
}

export function summaryOf(basket: Basket, address?: string) {
  const { id, name, symbol, visibility, weighting, stocks } = basket;
  return {
    id,
    name,
    symbol,
    visibility,
    weighting,
    status: address ? ("live" as const) : ("draft" as const),
    address,
    stockCount: stocks.length,
    // Enough to draw a card with
    topStocks: stocks.slice(0, TOP_STOCKS).map(each => each.symbol),
    createdAt: basket.createdAt.toISOString(),
    updatedAt: basket.updatedAt.toISOString(),
  };
}

/// One basket with each stock's share of it, as a fraction of 1, at today's liquidity
export function viewOf(basket: Basket, market: Stock[], address?: string) {
  const bySymbol = new Map(market.map(stock => [stock.symbol, stock]));
  const scored = basket.stocks.map(kept => {
    const stock = bySymbol.get(kept.symbol);
    const score = scoreOf(kept, stock, basket.weighting);
    return { kept, stock, score };
  });
  const total = scored.reduce((sum, { score }) => sum + score, 0);

  return {
    ...summaryOf(basket, address),
    stocks: scored.map(({ kept, stock, score }) => ({
      ...kept,
      name: stock?.name ?? kept.symbol,
      isBuyable: stock ? isBuyable(stock) : false,
      share: total ? score / total : 0,
    })),
  };
}
