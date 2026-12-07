import { CONDITION_MODE, RULE_KIND } from "@/constants/rules";
import { formatCompactUsd, formatPercent, formatCount } from "@/lib/format";
import { computePortfolioValue } from "@/lib/portfolios/portfolio";
import { isConditionTrue } from "@/lib/strategy/evaluate";
import type { Stock } from "@/types/markets";
import type { Portfolio } from "@/types/portfolios";

import type { Rule } from "@/types/rules";
import type { Condition, History } from "@/types/strategy";

import { readScheduleStanding } from "./trading-days";

export type RuleReading = {
  rule: Rule;
  reading: string;
  // How close to the line: 1 is on it. Missing for a rule with no line to be close to.
  closeness?: number;
  broken?: boolean;
  // For a trading-days rule on a day it doesn't allow: the next day it does
  waitingUntil?: string;
};

const listConditionSymbols = (condition: Condition): string[] =>
  "all" in condition
    ? condition.all.flatMap(listConditionSymbols)
    : "any" in condition
      ? condition.any.flatMap(listConditionSymbols)
      : [
          condition.left.symbol,
          ...("symbol" in condition.right ? [condition.right.symbol] : []),
        ];

// Whether a condition is true as of the latest day, from each stock's own prices lined up at their ends. Missing when there
// are no prices yet for a stock it reads.
function checkConditionNow(
  condition: Condition,
  stocks: Pick<Stock, "symbol" | "series">[]
): boolean | undefined {
  const symbols = [...new Set(listConditionSymbols(condition))];
  const series = symbols.map(
    symbol => stocks.find(stock => stock.symbol === symbol)?.series
  );
  if (series.some(one => !one?.length)) return undefined;
  const length = Math.min(...series.map(one => one?.length ?? 0));
  const history: History = Object.fromEntries(
    symbols.map((symbol, i) => [symbol, (series[i] ?? []).slice(-length)])
  );
  return isConditionTrue(condition, history, length - 1);
}

// How a portfolio gets out of a stock, which every list of rules puts first
// An exit is watched on its own and acts by selling; it never holds a trade back, so it is not one of the rules a trade is checked against
const EXIT_KINDS: Rule["kind"][] = [
  RULE_KIND.stopLoss,
  RULE_KIND.takeProfit,
  RULE_KIND.portfolioStop,
  RULE_KIND.trailingStop,
  RULE_KIND.limitSell,
  RULE_KIND.minHold,
  RULE_KIND.sellBy,
  RULE_KIND.sellWhen,
  RULE_KIND.sellOnFall,
];
export const isExitRule = ({ kind }: Rule) => EXIT_KINDS.includes(kind);
export const isExit = ({ rule }: RuleReading) => isExitRule(rule);

export const sortExitsFirst = (readings: RuleReading[]) => [
  ...readings.filter(isExit),
  ...readings.filter(reading => !isExit(reading)),
];

// Rules and exits counted apart but said together, so every place that counts them gives the same numbers
export const describeCounts = (rules: number, exits: number) =>
  [
    (rules > 0 || exits === 0) && formatCount(rules, "rule"),
    exits > 0 && formatCount(exits, "exit"),
  ]
    .filter(Boolean)
    .join(" · ");

export const findMaxWeight = (rules: Rule[]) =>
  rules.find(({ kind }) => kind === RULE_KIND.maxWeight)?.limit;

export function readRules(
  portfolio: Portfolio,
  rules: Rule[],
  stocks: Pick<Stock, "symbol" | "liquidity" | "series">[],
  now = new Date()
): RuleReading[] {
  const total = computePortfolioValue(portfolio) ?? 0;
  const invested = portfolio.holdings.reduce((sum, { cost }) => sum + cost, 0);
  const biggest = portfolio.holdings.toSorted(
    (first, second) => second.value - first.value
  )[0];
  const held = stocks.filter(
    ({ symbol, liquidity }) =>
      liquidity !== undefined &&
      portfolio.holdings.some(holding => holding.symbol === symbol)
  );
  const thinnest = held.toSorted(
    (first, second) => (first.liquidity ?? 0) - (second.liquidity ?? 0)
  )[0];
  const thinnestLiquidity = thinnest?.liquidity;

  return rules.map(rule => {
    const { kind, limit } = rule;
    if (kind === RULE_KIND.budget && limit) {
      return {
        rule,
        reading: `${invested.toFixed(0)} of ${limit} USDC invested, ${portfolio.cash.toFixed(0)} in cash`,
        closeness: invested / limit,
      };
    }
    if (kind === RULE_KIND.maxWeight && limit && biggest && total) {
      const weight = biggest.value / total;
      return {
        rule,
        reading: `Biggest is ${biggest.symbol} at ${formatPercent(weight)} of ${formatPercent(limit)}`,
        closeness: weight / limit,
      };
    }
    if (
      kind === RULE_KIND.liquidity &&
      limit &&
      thinnest &&
      thinnestLiquidity
    ) {
      return {
        rule,
        reading: `Thinnest is ${thinnest.symbol} at ${formatCompactUsd(thinnestLiquidity)}`,
        closeness: limit / thinnestLiquidity,
      };
    }
    if (
      (kind === RULE_KIND.stopLoss || kind === RULE_KIND.takeProfit) &&
      limit
    ) {
      const made = portfolio.holdings
        .filter(({ cost }) => cost > 0)
        .map(({ symbol, value, cost }) => ({
          symbol,
          change: value / cost - 1,
        }))
        .toSorted((first, second) =>
          kind === RULE_KIND.stopLoss
            ? first.change - second.change
            : second.change - first.change
        )[0];
      if (!made)
        return {
          rule,
          reading: "There is nothing held yet to check this against",
        };
      const closeness =
        kind === RULE_KIND.stopLoss
          ? Math.max(-made.change, 0) / limit
          : Math.max(made.change, 0) / limit;
      return {
        rule,
        reading: `${kind === RULE_KIND.stopLoss ? "Worst" : "Best"} is ${made.symbol} at ${formatPercent(made.change, { signed: true })}`,
        closeness: closeness >= 1 ? 1.001 : closeness,
      };
    }
    if (kind === RULE_KIND.portfolioStop && limit) {
      const series = portfolio.series.filter(value => value > 0);
      if (series.length < 2)
        return {
          rule,
          reading: "There is no history yet to check this against",
        };
      const fall = (series.at(-1) ?? 0) / Math.max(...series) - 1;
      return {
        rule,
        reading:
          fall === 0 ? "At its high" : `${formatPercent(-fall)} below its high`,
        closeness: Math.max(-fall, 0) / limit,
      };
    }
    if (kind === RULE_KIND.condition && rule.condition && rule.mode) {
      const met = checkConditionNow(rule.condition, stocks);
      if (met === undefined)
        return {
          rule,
          reading: "There are no prices yet to check this against",
        };
      return {
        rule,
        reading: met ? "It is true right now" : "It is not true right now",
        broken: rule.mode === CONDITION_MODE.never ? met : !met,
      };
    }
    if (kind === RULE_KIND.schedule && rule.schedule) {
      const standing = readScheduleStanding(rule.schedule, now);
      if (standing.isToday) return { rule, reading: "Today is a trading day" };
      if (!standing.next)
        return { rule, reading: "There is no trading day ahead" };
      return {
        rule,
        reading: `Next trading day: ${standing.next}`,
        waitingUntil: standing.next,
      };
    }
    if (kind === RULE_KIND.approval)
      return { rule, reading: "Nothing is bought or sold without your OK" };
    return { rule, reading: rule.detail ?? "" };
  });
}
