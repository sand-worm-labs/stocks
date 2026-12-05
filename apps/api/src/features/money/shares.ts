import { formatUnits } from "viem";

import { STOCK_DECIMALS } from "@/features/strategies/trading/trade.constants";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import type { Pool } from "@/infrastructure/chain/stock-market";

import { computePoolPrice } from "./swap-quote";

// What a share of a basket or a fund is worth. THE RULE here is the same as everywhere: only the test pools price what is held.

export const asUsdc = (value: bigint) =>
  Number(formatUnits(value, USDC_DECIMALS));

// What a basket holds: its cash that is invested (not deposits still waiting) and every stock at its pool's price. Undefined when a stock
// held has no price, rather than a total that leaves it out.
export function basketWorth(
  cash: bigint,
  pending: bigint,
  holdings: { units: bigint; pool?: Pool }[]
): number | undefined {
  let worth = asUsdc(cash - pending);
  for (const { units, pool } of holdings) {
    if (units === 0n) continue;
    if (!pool) return undefined;
    worth +=
      Number(formatUnits(units, STOCK_DECIMALS)) * computePoolPrice(pool);
  }
  return worth;
}

export function partOfWorth(
  shares: bigint,
  supply: bigint,
  worth: number | undefined
) {
  if (worth === undefined || supply === 0n) return undefined;
  return (Number(shares) / Number(supply)) * worth;
}

// The shares a share of the holding is. All of it is exactly what is held, so none is left behind by rounding.
export function sharesOf(held: bigint, share: number) {
  if (share >= 1) return held;
  return (held * BigInt(Math.round(share * 1e9))) / 1_000_000_000n;
}

// The fewest shares a fund must hand over for `amount`. An empty fund gives one share per unit of USDC.
export function leastShares(
  amount: bigint,
  supply: bigint,
  value: bigint,
  keptBps: bigint
) {
  const expected = supply === 0n ? amount : (amount * supply) / value;
  return (expected * keptBps) / 10_000n;
}
