import { type Address, type Hex, parseUnits } from "viem";

import { TEST_MARKET } from "@/features/strategies/trading/trade.constants";
import type {
  ChainTrade,
  StockChain,
} from "@/infrastructure/chain/stock-market";

export const usdc = (value: number) => parseUnits(String(value), 6);

// A market where every stock costs 100 test USDC, in pools deep enough that a trade barely moves them. What a wallet holds, what it has
// allowed and what the chain says a transaction did are set by the test.
export function fakeChain(symbols: string[]) {
  const tokens = new Map(
    symbols.map((symbol, i) => [
      symbol,
      `0x${String(i + 1).padStart(40, "0")}` as Address,
    ])
  );
  const balances = new Map<string, bigint>([[TEST_MARKET.usdc, usdc(10_000)]]);
  const allowances = new Map<string, bigint>();
  const trades = new Map<Hex, ChainTrade | undefined>();
  const chain: StockChain = {
    tokens: async () => tokens,
    pool: async () => ({
      usdcReserve: usdc(1_000_000),
      stockReserve: parseUnits("10000", 8),
      feeBps: 5,
    }),
    balance: async token => balances.get(token) ?? 0n,
    allowance: async token => allowances.get(token) ?? 0n,
    trade: async hash => trades.get(hash),
  };
  return { chain, tokens, balances, allowances, trades };
}
