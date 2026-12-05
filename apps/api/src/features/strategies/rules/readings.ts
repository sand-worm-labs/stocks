import { formatCompactUsd, formatPercent } from "@/common/utils/format";
import { computePortfolioValue } from "@/features/money/portfolio-value";
import { checkConditionNow } from "@/features/strategies/rules/price-series";
import { readTradeRule } from "@/features/strategies/rules/trade-readings";
import { readScheduleStanding } from "@/features/strategies/rules/trading-days";
import type { Stock } from "@/features/market/types/market.types";
import type { Portfolio } from "@/features/strategies/types/holding.types";

import type { Rule } from "@/features/strategies/types/rules.types";
import {
  CONDITION_MODE,
  RULE_KIND,
} from "@/features/strategies/rules/rules.constants";

export type RuleReading = {
  rule: Rule;
  reading: string;
  // How close to the line: 1 is on it. Missing for a rule with no line to be close to.
  closeness?: number;
  broken?: boolean;
  // For a trading-days rule on a day it doesn't allow: the next day it does
  waitingUntil?: string;
};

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
    if (rule.trade) {
      const standing = readTradeRule(rule.trade, { portfolio, stocks, now });
      return { rule, ...standing };
    }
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
