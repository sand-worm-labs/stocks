import { isLive } from "@/lib/portfolios/portfolio";
import type { Stock } from "@/types/markets";

import type { Holding, Portfolio } from "@/types/portfolios";

const round = (value: number) => Math.round(value * 100) / 100;

// THE RULE: a holding is worth what it can be sold for, where it is held. A strategy bought from a wallet holds our test market's tokens, so
// only that market's pools price it. Pricing it with the real token's price on Base shows a profit or a loss that nobody made.
export function priceAtPools(
  holdings: Holding[],
  pools: Record<string, number>
): Holding[] {
  // A stock whose pool couldn't be read stays at what was paid: its price is never borrowed from another market
  return holdings.map(holding => {
    const price = pools[holding.symbol];
    return price === undefined
      ? holding
      : { ...holding, value: round(holding.units * price) };
  });
}

// A strategy at the market's live prices. One bought from a wallet is left as it is: it was already valued at its pools.
export function markToMarket(
  portfolio: Portfolio,
  stocks: Pick<Stock, "symbol" | "price">[]
): Portfolio {
  if (!isLive(portfolio) || portfolio.trading === "wallet") return portfolio;

  return {
    ...portfolio,
    holdings: portfolio.holdings.map(holding => {
      const price = stocks.find(
        ({ symbol }) => symbol === holding.symbol
      )?.price;

      return {
        ...holding,
        cost: round(holding.units * holding.entryPrice),
        value:
          price === undefined ? holding.value : round(holding.units * price),
      };
    }),
  };
}
