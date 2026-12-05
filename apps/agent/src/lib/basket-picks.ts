import { MAX_BASKET_STOCKS } from "../constants";
import type { MarketStock } from "./market";

// What the model says to put in a basket: groups and single stocks, and not the finished list, so that hundreds of stocks cost a few words and a
// "most liquid 100" is counted by code and not by the model
export type BasketPicks = {
  isEveryStock: boolean;
  groups: string[];
  symbols: string[];
  without: string[];
  keepCurrent: boolean;
  mostLiquid?: number | null;
};

const normalizeWord = (word: string) => word.trim().toLowerCase();

// Whether a stock is named by a word: its token, its ticker, or a group it belongs to
function isNamedBy(stock: MarketStock, words: Set<string>) {
  const symbol = normalizeWord(stock.symbol);
  const ticker = symbol.replace(/c$/, "");
  const names = [
    symbol,
    ticker,
    stock.sector,
    stock.industry,
    ...stock.categories,
  ];
  return names.some(name => name && words.has(normalizeWord(name)));
}

const compareByLiquidity = (first: MarketStock, second: MarketStock) =>
  (second.liquidity ?? 0) - (first.liquidity ?? 0);

/// The symbols a basket gets from what the model chose, and whether some had to be left out to fit
export function pickStocks(
  market: MarketStock[],
  picks: BasketPicks,
  current: string[] = []
) {
  const wanted = new Set(
    [...picks.groups, ...picks.symbols].map(normalizeWord)
  );
  const unwanted = new Set(picks.without.map(normalizeWord));
  const kept = new Set(picks.keepCurrent ? current : []);

  const chosen = market.filter(
    stock =>
      (picks.isEveryStock ||
        kept.has(stock.symbol) ||
        isNamedBy(stock, wanted)) &&
      !isNamedBy(stock, unwanted)
  );

  const most = Math.min(
    picks.mostLiquid ?? MAX_BASKET_STOCKS,
    MAX_BASKET_STOCKS
  );
  const isTooMany = chosen.length > most;
  const fitting = isTooMany
    ? chosen.sort(compareByLiquidity).slice(0, most)
    : chosen;
  const wasCapped = isTooMany && most === MAX_BASKET_STOCKS;
  return { symbols: fitting.map(({ symbol }) => symbol), wasCapped };
}
