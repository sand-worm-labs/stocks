import { formatUnits } from "viem";

import { TRADE_SIDE, type TradeSide } from "@/features/money/trade.constants";
import { STOCK_DECIMALS } from "@/features/strategies/trading/trade.constants";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import type { Pool } from "@/infrastructure/chain/stock-market";

const BPS = 10_000n;

// What the pool says one whole stock costs in USDC, before any trade moves it
export const computePoolPrice = ({ usdcReserve, stockReserve }: Pool) =>
  Number(formatUnits(usdcReserve, USDC_DECIMALS)) /
  Number(formatUnits(stockReserve, STOCK_DECIMALS));

// What a swap gets from a pool: what goes in, less the fee, buys what the reserves give for it (the same sum as StockRouter)
export function quoteSwap(
  pool: Pool,
  side: TradeSide,
  amountIn: bigint,
  slippageBps: number
) {
  const reserveIn =
    side === TRADE_SIDE.buy ? pool.usdcReserve : pool.stockReserve;
  const reserveOut =
    side === TRADE_SIDE.buy ? pool.stockReserve : pool.usdcReserve;
  const afterFee = (amountIn * (BPS - BigInt(pool.feeBps))) / BPS;
  const amountOut = (reserveOut * afterFee) / (reserveIn + afterFee);
  const minOut = (amountOut * (BPS - BigInt(slippageBps))) / BPS;
  // How much worse than the pool's price before the trade this one lands, from its own size
  const impact = Number(afterFee) / Number(reserveIn + afterFee);
  return { amountOut, minOut, impact };
}
