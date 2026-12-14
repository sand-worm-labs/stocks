import type { CompanySnapshot } from "@/features/company/company.types";
import { getLedger, positionsOf } from "@/features/money/ledger";
import { listSymbols } from "@/features/strategies/language/evaluate";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { canRank, findShares, hasMethod, needsAccounts } from "./shares";

/// A stock's daily closes, oldest first, by its token's symbol. None when they can't be had, as for a stock that isn't listed yet.
export type ReadCloses = (symbol: string) => Promise<number[]>;

/// What the company behind a token had reported, oldest first. None when there are no accounts to read.
export type ReadAccounts = (symbol: string) => Promise<CompanySnapshot[]>;

/// Where the rules read the past from
export type MarketPast = { closes: ReadCloses; accounts: ReadAccounts };

/// For where there is no past to be had, as in a test of something else
export const NO_PAST: MarketPast = {
  closes: async () => [],
  accounts: async () => [],
};

export async function readEach<Value>(
  symbols: string[],
  read: (symbol: string) => Promise<Value>
) {
  const found = await Promise.all(symbols.map(read));
  return Object.fromEntries(symbols.map((symbol, i) => [symbol, found[i]!]));
}

// What these rules read of these stocks. Accounts are fetched only for a ranking that reads them.
async function readPast(
  symbols: string[],
  rules: RuleSpec[],
  past: MarketPast
) {
  const closes = await readEach(symbols, past.closes);
  const accounts = needsAccounts(rules)
    ? await readEach(symbols, past.accounts)
    : {};
  return { closes, accounts };
}

const hasAny = (closes: Record<string, number[]>) =>
  Object.values(closes).some(series => series.length > 0);

/// Today's shares for a strategy by its rules, for buying it. Nothing when what the rules read can't be had, since buying equal parts then
/// would not be what was asked for.
export async function readBuyShares(
  symbols: string[],
  rules: RuleSpec[],
  past: MarketPast
) {
  if (!hasMethod(rules)) return findShares(symbols, rules);
  const known = await readPast(symbols, rules, past);
  if (!hasAny(known.closes) || !canRank(symbols, rules, known))
    return undefined;
  return findShares(symbols, rules, known);
}

/// The shares a strategy that is trading is put back to, when its rules read the past. A ranking is taken over all its stocks, so one not
/// held can come in; a split alone is over what is held, since a person who sold a stock meant to. Nothing when the rules read nothing, or
/// it can't be had: the plan made at research then stands.
export async function readTargetShares(
  record: StrategyRecord,
  past: MarketPast
) {
  if (!hasMethod(record.rules)) return undefined;
  const all = listSymbols(record.strategy.root);
  const held = positionsOf(getLedger(record)).holdings.map(
    ({ symbol }) => symbol
  );
  const isRanked = record.rules.some(rule => rule.type === RULE_TYPE.pickTop);
  const symbols = isRanked ? all : all.filter(symbol => held.includes(symbol));
  const known = await readPast(symbols, record.rules, past);
  if (!hasAny(known.closes) || !canRank(symbols, record.rules, known))
    return undefined;
  return findShares(symbols, record.rules, known);
}
