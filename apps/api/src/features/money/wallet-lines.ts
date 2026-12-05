import { formatUnits } from "viem";

import { LEDGER_KIND, TRADE_SIDE } from "@/features/money/trade.constants";
import {
  STOCK_DECIMALS,
  TRADE_CHAIN,
} from "@/features/strategies/trading/trade.constants";
import type { LedgerLine } from "@/features/strategies/types/strategy-record";
import { USDC_DECIMALS } from "@/infrastructure/chain/chains";
import type { ChainSwap } from "@/infrastructure/chain/stock-market";

// The market's pools take 0.05% of what goes into them
const POOL_FEE_RATE = 0.0005;

// A transaction's swaps as ledger lines. A purchase is money put in and spent at once, and a sale is money taken straight out, because the
// person's wallet holds the USDC: a strategy traded from a wallet never keeps cash of its own.
export function toLedgerLines(
  swaps: (ChainSwap & { symbol: string })[],
  at: string,
  txHash: string
): LedgerLine[] {
  const receipt = {
    at,
    txHash,
    chainId: TRADE_CHAIN.id,
    wallet: swaps[0]!.trader.toLowerCase(),
  };
  const trades = swaps.map(
    ({ side, symbol, usdc: rawUsdc, units: rawUnits }): LedgerLine => {
      const usdc = Number(formatUnits(rawUsdc, USDC_DECIMALS));
      const units = Number(formatUnits(rawUnits, STOCK_DECIMALS));
      const isBuy = side === TRADE_SIDE.buy;
      return {
        kind: side,
        symbol,
        units: isBuy ? units : -units,
        price: usdc / units,
        usdc: isBuy ? -usdc : usdc,
        fee: usdc * POOL_FEE_RATE,
        ...receipt,
      };
    }
  );
  const net = trades.reduce((sum, { usdc }) => sum + usdc, 0);
  const total =
    Math.round(Math.abs(net) * 10 ** USDC_DECIMALS) / 10 ** USDC_DECIMALS;
  if (net < 0)
    return [{ kind: LEDGER_KIND.deposit, usdc: total, ...receipt }, ...trades];
  return [...trades, { kind: LEDGER_KIND.withdraw, usdc: -total, ...receipt }];
}
