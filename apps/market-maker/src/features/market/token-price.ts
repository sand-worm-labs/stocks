import type { TokenMarket } from "../../infrastructure/market-data/market-data.js";

// Which price a test pool is kept at, so that buying on the test network is like buying the real token:
// - the real token's own price on Base, when its market is deep enough to be believed;
// - otherwise what the share is worth times the shares one token stands for, which tracks the real tokens within a few percent;
// - nothing, when a deep market and the share disagree widely: one of them is wrong, and a pool is never moved to a price in doubt.

// The least a real pool must hold for its price to be believed
export const REAL_MARKET_FLOOR_USD = 10_000;
// How far the two may be apart, as a fraction, before neither is trusted
export const MOST_SOURCE_GAP = 0.1;

export type Chosen = { priceUsd: number } | { doubt: string } | undefined;

export function choosePrice(
  real: TokenMarket | undefined,
  fromShare: number | undefined
): Chosen {
  const isTraded =
    real !== undefined && real.liquidityUsd >= REAL_MARKET_FLOOR_USD;
  if (!isTraded)
    return fromShare === undefined ? undefined : { priceUsd: fromShare };
  if (fromShare === undefined) return { priceUsd: real.priceUsd };

  const gap = Math.abs(real.priceUsd / fromShare - 1);
  if (gap > MOST_SOURCE_GAP)
    return {
      doubt: `the token trades at ${real.priceUsd.toFixed(2)} but its shares are worth ${fromShare.toFixed(2)}`,
    };
  return { priceUsd: real.priceUsd };
}
