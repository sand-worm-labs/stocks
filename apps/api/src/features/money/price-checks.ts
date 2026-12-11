import { formatUnits, parseUnits } from "viem";

import { TRADE_SIDE } from "@/features/money/trade.constants";
import { STOCK_DECIMALS } from "@/features/strategies/trading/trade.constants";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import type { Pool } from "@/infrastructure/chain/stock-market";
import { computePoolPrice, quoteSwap } from "./swap-quote";

// NO QUIET FALLBACKS: when a number shown for a wallet's strategy can't be fully trusted, the person is told which and why. Nothing here
// changes a value; it says what is wrong with one.

// How far a pool may be from the real market before the person is told. It never stops a trade.
export const MOST_QUIET_GAP = 0.03;
// How much less than the value shown a sale may return, as a fraction, before the person is told
export const MOST_SALE_SHORTFALL = 0.02;

export type PriceCheck = {
  symbol: string;
  // "unavailable": no price could be read. "unchecked": nothing to compare it with. "off-market": far from the real token's price.
  // "thin": selling would bring clearly less than the value shown.
  problem: "unavailable" | "unchecked" | "off-market" | "thin";
  message: string;
};

type Held = { symbol: string; units: number };

const priceGap = (poolPrice: number, marketPrice: number) =>
  poolPrice / marketPrice - 1;

// What selling all of a holding now would put in the wallet
export function quoteSale(pool: Pool, units: number) {
  const amountIn = parseUnits(units.toFixed(STOCK_DECIMALS), STOCK_DECIMALS);
  const { amountOut } = quoteSwap(pool, TRADE_SIDE.sell, amountIn, 0);
  return Number(formatUnits(amountOut, USDC_DECIMALS));
}

function checkOne(
  { symbol, units }: Held,
  pool: Pool | undefined,
  real: number | undefined
): PriceCheck[] {
  if (!pool)
    return [
      {
        symbol,
        problem: "unavailable",
        message: `${symbol}'s price couldn't be read just now. It is counted at what you paid, so its profit or loss is not known.`,
      },
    ];

  const price = computePoolPrice(pool);
  const checks: PriceCheck[] = [];
  if (!real)
    checks.push({
      symbol,
      problem: "unchecked",
      message: `${symbol}'s real market price couldn't be read just now, so its test price isn't checked.`,
    });
  const gap = real ? priceGap(price, real) : 0;
  if (real && Math.abs(gap) > MOST_QUIET_GAP) {
    const side = gap < 0 ? "below" : "above";
    const message = `${symbol} is priced at ${price.toFixed(2)} USDC on the test market, ${(Math.abs(gap) * 100).toFixed(1)}% ${side} the real ${real.toFixed(2)}. What you see is not how the real stock is doing.`;
    checks.push({ symbol, problem: "off-market", message });
  }

  const shown = units * price;
  const brought = quoteSale(pool, units);
  if (shown > 0 && 1 - brought / shown > MOST_SALE_SHORTFALL)
    checks.push({
      symbol,
      problem: "thin",
      message: `Selling all your ${symbol} now would bring about ${brought.toFixed(2)} USDC, not the ${shown.toFixed(2)} shown: its pool is small.`,
    });
  return checks;
}

// Everything the person should be told about the prices of what they hold
export const checkPrices = (
  holdings: Held[],
  pools: Record<string, Pool>,
  market: Record<string, number>
) =>
  holdings.flatMap(holding =>
    checkOne(holding, pools[holding.symbol], market[holding.symbol])
  );
