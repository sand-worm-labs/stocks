import {
  accountsOn,
  correlation,
  earningsYield,
  momentum,
  trend,
  volatility,
  worstFall,
  yearly,
} from "./measures";
import { PLAYBOOK, RANKING_CAVEAT } from "./playbook";
import { readEach, type MarketPast } from "./read-shares";
import type { CompanySnapshot } from "@/features/company/company.types";

// How each stock has behaved, worked out from its daily closes, and what its company last reported, with the methods there are to choose
// among. A description of the past for a person or an agent to weigh, never a forecast.

export const MOST_MEASURED = 12;

const LAST_YEAR = 252;
// From this much moving together on average, a list of stocks is closer to one bet than to many
const TOGETHER = 0.6;

// Every pair of them, and how closely the two have moved over the last year
function averageTogether(series: number[][]) {
  const pairs = series.flatMap((first, i) =>
    series.slice(i + 1).flatMap(second => {
      const found = correlation(
        first.slice(-LAST_YEAR),
        second.slice(-LAST_YEAR)
      );
      return found === undefined ? [] : [found];
    })
  );
  if (!pairs.length) return undefined;
  return pairs.reduce((sum, each) => sum + each, 0) / pairs.length;
}

function describeTogether(average: number, count: number) {
  if (average < TOGETHER) return undefined;
  return `These ${count} stocks have mostly moved together, so they are closer to one bet than to ${count}.`;
}

function measure(
  symbol: string,
  closes: number[],
  snapshots: CompanySnapshot[],
  day: string
) {
  const swing = volatility(closes);
  const accounts = accountsOn(snapshots, day);
  return {
    symbol,
    // Return over 12 months, leaving out the latest
    momentum: momentum(closes),
    // How far above (or below) its 200-day average
    trend: trend(closes),
    // How much it swings, as a yearly rate
    volatility: swing === undefined ? undefined : yearly(swing),
    // The worst fall of the last year
    worstFall: closes.length ? worstFall(closes.slice(-LAST_YEAR)) : undefined,
    // A year's gross profit for each dollar of assets
    quality: accounts?.quality,
    // A year's earnings for each dollar of the company's price
    earningsYield: earningsYield(accounts, closes.at(-1)),
    salesGrowth: accounts?.salesGrowth,
    earningsGrowth: accounts?.earningsGrowth,
    owed: accounts?.owed,
    // The last day the accounts read cover
    accountsTo: accounts?.end,
  };
}

export async function measureStocks(
  symbols: string[],
  past: MarketPast,
  day = new Date().toISOString().slice(0, 10)
) {
  const closes = await readEach(symbols, past.closes);
  const accounts = await readEach(symbols, past.accounts);
  const series = symbols.map(symbol => closes[symbol] ?? []);
  const average = averageTogether(series);
  return {
    stocks: symbols.map((symbol, i) =>
      measure(symbol, series[i]!, accounts[symbol] ?? [], day)
    ),
    together:
      average === undefined
        ? undefined
        : { average, warning: describeTogether(average, symbols.length) },
    methods: PLAYBOOK,
    note: RANKING_CAVEAT,
  };
}

export type StockMeasures = Awaited<ReturnType<typeof measureStocks>>;
