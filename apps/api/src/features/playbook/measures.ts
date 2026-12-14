// What a stock's own past closes say about it, oldest first, and what its company's filed accounts say. Each describes what has happened,
// never what will. The notebook's test works the same numbers out in Python (research/sandworm/method-cells.ts), so what is tested is what
// is bought.

import type { CompanySnapshot } from "@/features/company/company.types";

export const MOMENTUM_DAYS = 252;
// The latest month is left out of the 12-month return: over a few weeks prices tend to turn back
export const MOMENTUM_SKIP_DAYS = 21;
export const TREND_DAYS = 200;
export const VOLATILITY_DAYS = 63;

const TRADING_DAYS_A_YEAR = 252;

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

const dailyMoves = (closes: number[]) =>
  closes.slice(1).map((close, day) => close / closes[day]! - 1);

/// The return over the last 12 months, leaving out the latest one. Missing with less than that much history.
export function momentum(closes: number[]) {
  if (closes.length <= MOMENTUM_DAYS) return undefined;
  const then = closes.at(-1 - MOMENTUM_DAYS)!;
  const lately = closes.at(-1 - MOMENTUM_SKIP_DAYS)!;
  return lately / then - 1;
}

/// How far the last close is above (or below) its 200-day average, as a fraction of the average
export function trend(closes: number[]) {
  if (closes.length < TREND_DAYS) return undefined;
  const average = mean(closes.slice(-TREND_DAYS));
  return closes.at(-1)! / average - 1;
}

/// How much it swings from one day to the next, over the last quarter
export function volatility(closes: number[]) {
  if (closes.length <= VOLATILITY_DAYS) return undefined;
  const moves = dailyMoves(closes.slice(-1 - VOLATILITY_DAYS));
  const average = mean(moves);
  const squares = moves.map(move => (move - average) ** 2);
  return Math.sqrt(mean(squares));
}

export const yearly = (dailyVolatility: number) =>
  dailyVolatility * Math.sqrt(TRADING_DAYS_A_YEAR);

/// The deepest fall from a high to a later low, as a negative fraction
export function worstFall(closes: number[]) {
  let peak = 0;
  let worst = 0;
  for (const close of closes) {
    peak = Math.max(peak, close);
    worst = Math.min(worst, close / peak - 1);
  }
  return worst;
}

/// How closely two stocks have moved from day to day, from -1 to 1, over the days both lists end with
export function correlation(first: number[], second: number[]) {
  const days = Math.min(first.length, second.length);
  if (days < 3) return undefined;
  const a = dailyMoves(first.slice(-days));
  const b = dailyMoves(second.slice(-days));
  const meanA = mean(a);
  const meanB = mean(b);
  const together = a.reduce(
    (sum, move, day) => sum + (move - meanA) * (b[day]! - meanB),
    0
  );
  const spreadA = a.reduce((sum, move) => sum + (move - meanA) ** 2, 0);
  const spreadB = b.reduce((sum, move) => sum + (move - meanB) ** 2, 0);
  if (!spreadA || !spreadB) return undefined;
  return together / Math.sqrt(spreadA * spreadB);
}

// Accounts older than this say too little about the company now
const STALE_DAYS = 200;
const DAY_MS = 24 * 60 * 60_000;

/// What the company had on file before a day. A filing made that day isn't counted, as it may have come after the close.
export function accountsOn(snapshots: CompanySnapshot[], day: string) {
  const found = snapshots.findLast(snapshot => snapshot.filed < day);
  if (!found) return undefined;
  const age = (Date.parse(day) - Date.parse(found.end)) / DAY_MS;
  return age > STALE_DAYS ? undefined : found;
}

/// A year's earnings for each dollar the company is priced at: the higher, the cheaper the share is for what it earns
export function earningsYield(
  accounts: CompanySnapshot | undefined,
  price: number | undefined
) {
  if (!accounts?.shares || accounts.earnings === undefined || !price)
    return undefined;
  const found = accounts.earnings / (accounts.shares * price);
  // Past this the figures don't match each other (a share count in another unit), and it is no reading at all
  return Math.abs(found) < 1 ? found : undefined;
}
