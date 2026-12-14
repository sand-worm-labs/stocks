import type { CompanySnapshot } from "@/features/company/company.types";
import {
  RANKING,
  type PickRule,
  type Ranking,
  rankingWeights,
  readsAccounts,
} from "@/features/strategies/rules/method-rules";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import { DEFAULT_WEIGHTS, scoreCompany } from "@/features/scorecard/score";
import type { RuleSpec } from "@/features/strategies/rules/spec";

import {
  accountsOn,
  earningsYield,
  momentum,
  trend,
  volatility,
  yearly,
} from "./measures";

// How much of a strategy's money belongs in each of its stocks, by its rules: the one sum behind what a purchase buys and what a rebalance
// puts right. The notebook's test does the same in Python (research/sandworm/method-cells.ts) and the two are tested against each other.

/// What the rules may read of each stock, up to the day they are worked out
export type StockPast = {
  closes?: Record<string, number[]>;
  accounts?: Record<string, CompanySnapshot[]>;
  day?: string;
};

type Read = { closes: number[]; accounts?: CompanySnapshot };

// The scorecard's mark from what could be known on a past day: the price and the accounts
function overall({ closes, accounts }: Read, rule: PickRule) {
  const swing = volatility(closes);
  const { score } = scoreCompany(
    {
      momentum: momentum(closes),
      trend: trend(closes),
      volatility: swing === undefined ? undefined : yearly(swing),
      quality: accounts?.quality,
      salesGrowth: accounts?.salesGrowth,
      earningsGrowth: accounts?.earningsGrowth,
      owed: accounts?.owed,
      earningsYield: earningsYield(accounts, closes.at(-1)),
    },
    { ...DEFAULT_WEIGHTS, ...rankingWeights(rule) }
  );
  return score;
}

type Measuring = (stock: Read, rule: PickRule) => number | undefined;

const MEASURE: Record<Ranking, Measuring> = {
  momentum: ({ closes }) => momentum(closes),
  trend: ({ closes }) => trend(closes),
  volatility: ({ closes }) => volatility(closes),
  quality: ({ accounts }) => accounts?.quality,
  value: ({ closes, accounts }) => earningsYield(accounts, closes.at(-1)),
  score: overall,
};

const today = () => new Date().toISOString().slice(0, 10);

// Each stock the ranking can read, with what it reads of it
function readRanking(rule: PickRule, symbols: string[], past: StockPast) {
  const { closes = {}, accounts = {}, day = today() } = past;
  return symbols.flatMap(symbol => {
    const read = {
      closes: closes[symbol] ?? [],
      accounts: accountsOn(accounts[symbol] ?? [], day),
    };
    const reading = MEASURE[rule.by](read, rule);
    return reading === undefined ? [] : [{ symbol, reading }];
  });
}

/// Whether a ranking by company accounts has enough of them to choose by. Without that it would quietly hold everything.
export function canRank(symbols: string[], rules: RuleSpec[], past: StockPast) {
  const rule = rules.find(one => one.type === RULE_TYPE.pickTop);
  if (!rule || !readsAccounts(rule)) return true;
  if (readRanking(rule, symbols, past).length < rule.count) return false;
  // A score can be had from prices alone, which would not be the ranking asked for if no accounts could be read at all
  const { accounts = {}, day = today() } = past;
  return symbols.some(symbol => accountsOn(accounts[symbol] ?? [], day));
}

/// Whether the rules read companies' accounts, which are only fetched when they do
export const needsAccounts = (rules: RuleSpec[]) =>
  rules.some(rule => rule.type === RULE_TYPE.pickTop && readsAccounts(rule));

/// Whether the rules need past prices to say what goes where
export const hasMethod = (rules: RuleSpec[]) =>
  rules.some(
    ({ type }) => type === RULE_TYPE.split || type === RULE_TYPE.pickTop
  );

// The stocks the ranking keeps, or all of them when there is no ranking or too little to rank that many by
function choose(symbols: string[], rules: RuleSpec[], past: StockPast) {
  const rule = rules.find(one => one.type === RULE_TYPE.pickTop);
  if (!rule) return symbols;
  const read = readRanking(rule, symbols, past);
  if (read.length < rule.count) return symbols;
  // The calmest is the best of a ranking by swings; for the others more is better
  const direction = rule.by === RANKING.volatility ? 1 : -1;
  const ranked = read.toSorted(
    (first, second) => (first.reading - second.reading) * direction
  );
  return ranked.slice(0, rule.count).map(({ symbol }) => symbol);
}

// What each chosen stock counts for against the others: one each, or less the more it swings
function weigh(
  chosen: string[],
  rules: RuleSpec[],
  closes: Record<string, number[]>
) {
  const equal = chosen.map(() => 1);
  if (!rules.some(rule => rule.type === RULE_TYPE.split)) return equal;
  const swings = chosen.map(symbol => volatility(closes[symbol] ?? []));
  // With a stock whose swings aren't known, there is nothing fair to set it against
  if (swings.some(swing => !swing)) return equal;
  return swings.map(swing => 1 / swing!);
}

/// Each stock's share of the money, from what is known up to now (nothing is needed without a split or ranking). No share is past the cap, so
/// the shares can come to less than the whole, and the rest stays in cash.
export function findShares(
  symbols: string[],
  rules: RuleSpec[],
  past: StockPast = {}
) {
  const { closes = {} } = past;
  const capped = rules.find(rule => rule.type === RULE_TYPE.maxWeight);
  const cap = capped?.type === RULE_TYPE.maxWeight ? capped.limit : 1;
  const chosen = choose(symbols, rules, past);
  const weights = weigh(chosen, rules, closes);
  const whole = weights.reduce((sum, weight) => sum + weight, 0);
  return new Map(
    chosen.map((symbol, i) => [symbol, Math.min(weights[i]! / whole, cap)])
  );
}
