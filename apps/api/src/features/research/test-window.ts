import {
  MOMENTUM_DAYS,
  TREND_DAYS,
  VOLATILITY_DAYS,
} from "@/features/playbook/measures";
import { RANKING } from "@/features/strategies/rules/method-rules";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { DailyPrices } from "./prices";

// Which days a backtest runs on. A rule that reads the past (a 200-day average) is given the days before the test starts, so it can act from
// the first day instead of sitting idle until the test itself has run that long.

const TRADING_DAYS_A_YEAR = 252;
const DAY_MS = 24 * 60 * 60 * 1000;
// Holidays make some stretches longer than the average, so a little more is asked for than the sum says
const HOLIDAY_SLACK_DAYS = 10;
// A price history that starts this much after the period does was cut short by a stock's age, not by a weekend or a holiday
const SHORT_BY_DAYS = 7;
const MOST_YEARS_OF_PRICES = 10;

export type TestWindow = DailyPrices & {
  // The closes before the first day tested, which only the rules read
  before: Record<string, number[]>;
  warmUpDays: number;
  // True when there are prices for less of the period than was asked for
  isShortOfPeriod: boolean;
};

// Every `days` a rule holds, however deep in its conditions
function daysIn(value: unknown): number[] {
  if (Array.isArray(value)) return value.flatMap(daysIn);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, held]) =>
    key === "days" && typeof held === "number" ? [held] : daysIn(held)
  );
}

// What a ranking reads: the closes before today that its measure needs
const RANKING_DAYS = {
  [RANKING.momentum]: MOMENTUM_DAYS,
  [RANKING.trend]: TREND_DAYS - 1,
  [RANKING.volatility]: VOLATILITY_DAYS,
  // Accounts are dated by when they were filed; only the day's own price is read
  [RANKING.quality]: 0,
  [RANKING.value]: 0,
  // The longest thing the scorecard reads of a price
  [RANKING.score]: MOMENTUM_DAYS,
};

function daysOfMethod(rule: RuleSpec) {
  if (rule.type === RULE_TYPE.pickTop) return RANKING_DAYS[rule.by];
  return rule.type === RULE_TYPE.split ? VOLATILITY_DAYS : 0;
}

/// How many trading days back the rules read. A minimum hold counts days forward from a purchase, so it needs no history.
export function lookbackOf(rules: RuleSpec[]) {
  const reading = rules.filter(({ type }) => type !== RULE_TYPE.minHold);
  return Math.max(0, ...daysIn(reading), ...rules.map(daysOfMethod));
}

/// How many whole years of prices to ask for, to cover the period and what the rules read before it. Prices are counted back from
/// today, so a test that ends earlier needs the days since its end too.
export function yearsToFetch(
  periodDays: number,
  lookback: number,
  endDate?: string
) {
  const warmUp = lookback
    ? Math.ceil((lookback * 365) / TRADING_DAYS_A_YEAR) + HOLIDAY_SLACK_DAYS
    : 0;
  const sinceEnd = endDate
    ? Math.ceil((Date.now() - Date.parse(endDate)) / DAY_MS)
    : 0;
  const days = periodDays + warmUp + sinceEnd;
  return Math.min(MOST_YEARS_OF_PRICES, Math.ceil(days / 365));
}

const daysBefore = (date: string, days: number) =>
  new Date(Date.parse(date) - days * DAY_MS).toISOString().slice(0, 10);

// The prices as they stood on `endDate`: nothing after it
function cutAfter({ dates, closes }: DailyPrices, endDate: string) {
  const kept = dates.filter(date => date <= endDate).length;
  return {
    dates: dates.slice(0, kept),
    closes: Object.fromEntries(
      Object.entries(closes).map(([ticker, series]) => [
        ticker,
        series.slice(0, kept),
      ])
    ),
  };
}

/// The prices cut to the `periodDays` up to the end of the test, with up to `lookback` days before them kept apart
export function cutToPeriod(
  prices: DailyPrices,
  periodDays: number,
  lookback: number,
  endDate?: string
): TestWindow {
  const { dates, closes } = endDate ? cutAfter(prices, endDate) : prices;
  const from = daysBefore(dates.at(-1) ?? "", periodDays);
  const first = Math.max(
    0,
    dates.findIndex(date => date >= from)
  );
  const warmUpFrom = Math.max(0, first - lookback);
  const sliceCloses = (start: number, end?: number) =>
    Object.fromEntries(
      Object.entries(closes).map(([ticker, series]) => [
        ticker,
        series.slice(start, end),
      ])
    );
  return {
    dates: dates.slice(first),
    closes: sliceCloses(first),
    before: sliceCloses(warmUpFrom, first),
    warmUpDays: first - warmUpFrom,
    isShortOfPeriod: (dates[0] ?? "") > daysBefore(from, -SHORT_BY_DAYS),
  };
}
