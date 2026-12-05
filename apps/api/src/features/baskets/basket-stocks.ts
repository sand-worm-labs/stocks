import { isBuyable, underlyingTicker } from "@/features/market/stock";
import type { Stock } from "@/features/market/types/market.types";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";

import type { Weighting } from "./basket.constants";
import type { BasketStock } from "./entities/basket.entity";

// Enough to act on without a refusal that runs to hundreds of names
const MOST_NAMED = 10;

const named = (symbols: string[]) => {
  const more = symbols.length - MOST_NAMED;
  const shown = symbols.slice(0, MOST_NAMED).join(", ");
  return more > 0 ? `${shown} and ${more} more` : shown;
};

// A stock can be asked for by its token (NVDAc) or its share's ticker (NVDA), in any case
function byAnyName(stocks: Stock[]) {
  const names = new Map<string, Stock>();
  for (const stock of stocks) {
    names.set(underlyingTicker(stock.symbol).toUpperCase(), stock);
    names.set(stock.symbol.toUpperCase(), stock);
  }
  return names;
}

/// The stocks asked for as they are to be kept, or a refusal that names what is wrong with them
export function resolveStocks(
  asked: BasketStock[],
  market: Stock[],
  weighting: Weighting
): BasketStock[] {
  if (!market.length)
    throw new StrategyError(
      "The list of stocks isn't available just now. Try again in a moment",
      503
    );
  const names = byAnyName(market);
  const matched = asked.map(each => {
    const stock = names.get(each.symbol.toUpperCase());
    return { ...each, stock };
  });

  const refused = matched
    .filter(({ stock }) => !stock || !isBuyable(stock))
    .map(({ symbol }) => symbol);
  if (refused.length)
    throw new StrategyError(
      `These can't be bought on Base: ${named(refused)}`,
      400
    );

  const symbols = matched.map(({ stock }) => stock!.symbol);
  const repeated = symbols.filter((symbol, at) => symbols.indexOf(symbol) < at);
  if (repeated.length)
    throw new StrategyError(`Listed twice: ${named(repeated)}`, 400);

  if (weighting !== "custom") return symbols.map(symbol => ({ symbol }));

  const unweighted = matched
    .filter(({ weight }) => weight === undefined)
    .map(({ symbol }) => symbol);
  if (unweighted.length)
    throw new StrategyError(
      `Give each stock a weight. Missing: ${named(unweighted)}`,
      400
    );
  return matched.map(({ weight }, at) => ({ symbol: symbols[at]!, weight }));
}
