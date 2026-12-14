import type { PoolQuote } from "@/infrastructure/datasource/datasource.types";

// Anyone may open a pool and set it to any price, and one nobody trades in keeps it: a share worth 1 USD once showed 21 million here. With
// this much traded in a day a price is the market's own; with less it has to agree with the share, by the gap the test market goes by.
export const TRADED_ENOUGH_USD = 1_000;
export const MOST_SHARE_GAP = 0.1;

export const isThinlyTraded = ({ volume24h = 0 }: PoolQuote) =>
  volume24h < TRADED_ENOUGH_USD;

/// Whether a pool's price can stand for the stock. `worth` is what the shares behind one token are worth, when that is known.
export function isBelievable(pool: PoolQuote, worth: number | undefined) {
  if (!isThinlyTraded(pool) || worth === undefined) return true;
  return Math.abs(pool.price / worth - 1) <= MOST_SHARE_GAP;
}
