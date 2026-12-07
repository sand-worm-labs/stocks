import { compareLiquidity } from "@/lib/markets/filter";
import { getCategories, getStocks } from "@/lib/markets/source";
import { isBuyable } from "@/lib/markets/stock";

// What the builder picks from: only what can be bought, most liquid first, and only what a row shows
export async function getBasketChoices() {
  const [stocks, categories] = await Promise.all([
    getStocks(),
    getCategories(),
  ]);
  return {
    stocks: stocks
      .filter(isBuyable)
      .sort(compareLiquidity)
      .map(({ symbol, name, liquidity = 0 }) => ({ symbol, name, liquidity })),
    categories: categories.filter(({ symbols }) => symbols.length),
  };
}
