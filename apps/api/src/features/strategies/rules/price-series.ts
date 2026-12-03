import { holds } from "@/features/strategies/language/evaluate";
import type { Stock } from "@/features/market/types/market.types";
import type {
  Condition,
  History,
} from "@/features/strategies/types/strategy.types";

export type Series = Pick<Stock, "symbol" | "series">;

const symbolsIn = (condition: Condition): string[] => {
  if ("all" in condition) return condition.all.flatMap(symbolsIn);
  if ("any" in condition) return condition.any.flatMap(symbolsIn);
  const { left, right } = condition;
  return "symbol" in right ? [left.symbol, right.symbol] : [left.symbol];
};

// Whether a condition is true on the latest prices, or nothing when a stock it reads has none
export function conditionNow(
  condition: Condition,
  stocks: Series[]
): boolean | undefined {
  const symbols = [...new Set(symbolsIn(condition))];
  const series = symbols.map(
    symbol => stocks.find(stock => stock.symbol === symbol)?.series
  );
  if (series.some(one => !one?.length)) return undefined;
  const length = Math.min(...series.map(one => one?.length ?? 0));
  const history: History = Object.fromEntries(
    symbols.map((symbol, i) => [symbol, (series[i] ?? []).slice(-length)])
  );
  return holds(condition, history, length - 1);
}

// How far the latest price is below the highest of the last `days` closes, as a fraction. Both come from one series, so two markets'
// prices are never compared.
export function fallFromHigh(
  symbol: string,
  days: number,
  stocks: Series[]
): number | undefined {
  const series = stocks.find(stock => stock.symbol === symbol)?.series;
  const recent = series?.slice(-days);
  const latest = recent?.at(-1);
  if (!recent || latest === undefined) return undefined;
  const high = Math.max(...recent);
  return high > 0 ? 1 - latest / high : undefined;
}
