import { isConditionTrue } from "@/features/strategies/language/evaluate";
import {
  computeCumulativeReturn,
  read,
} from "@/features/strategies/language/indicators";
import type { Stock } from "@/features/market/types/market.types";
import type {
  Condition,
  History,
} from "@/features/strategies/types/strategy.types";

export type Series = Pick<Stock, "symbol" | "series">;

type Reading = Extract<Condition, { op: unknown }>["left"];

// Everything a condition has to read to be worked out
const listReadings = (condition: Condition): Reading[] => {
  if ("all" in condition) return condition.all.flatMap(listReadings);
  if ("any" in condition) return condition.any.flatMap(listReadings);
  const { left, right } = condition;
  return "symbol" in right ? [left, right] : [left];
};

// The stocks a condition reads the prices of
export const listConditionSymbols = (condition: Condition) => [
  ...new Set(listReadings(condition).map(({ symbol }) => symbol)),
];

// Whether a condition is true on the latest prices, or nothing when a stock it reads has none, or too few days of them. An unread
// condition must not pass for a false one: a "never trade while" rule would then let every buy through.
export function checkConditionNow(
  condition: Condition,
  stocks: Series[]
): boolean | undefined {
  const readings = listReadings(condition);
  const symbols = [...new Set(readings.map(({ symbol }) => symbol))];
  const series = symbols.map(
    symbol => stocks.find(stock => stock.symbol === symbol)?.series
  );
  if (series.some(one => !one?.length)) return undefined;
  const length = Math.min(...series.map(one => one?.length ?? 0));
  const history: History = Object.fromEntries(
    symbols.map((symbol, i) => [symbol, (series[i] ?? []).slice(-length)])
  );
  const latest = length - 1;
  const isUnread = readings.some(
    ({ symbol, indicator }) =>
      read(history[symbol], latest, indicator) === undefined
  );
  if (isUnread) return undefined;
  return isConditionTrue(condition, history, latest);
}

// How far the latest price is below the close `days` trading days before it, as a fraction. Below zero when it has risen.
export function computeFallOver(
  symbol: string,
  days: number,
  stocks: Series[]
): number | undefined {
  const series = stocks.find(stock => stock.symbol === symbol)?.series;
  if (!series) return undefined;
  const change = computeCumulativeReturn(series, series.length - 1, days);
  return change === undefined ? undefined : -change;
}

// How far the latest price is below the highest of the last `days` closes, as a fraction. Both come from one series, so two markets'
// prices are never compared.
export function computeFallFromHigh(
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
