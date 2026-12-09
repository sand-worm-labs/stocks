import { TRADE_SIDE } from "@/lib/money/trade.constants";
import type { WalletTradeRequest } from "@/lib/strategies/client";
import type { WalletTrade } from "@/types/agent";

/// What a trade the agent proposed asks of the API's planner, which prices it when the wallet is about to sign. Nothing for a buy that
/// names no amount: the agent's card always carries one.
export function toWalletRequest(
  { action, amount, symbols, share }: WalletTrade,
  slippageBps: number
): WalletTradeRequest | undefined {
  if (action === "close" || action === "rebalance")
    return { action, slippageBps };
  if (action === "sell") return { action, symbols, share, slippageBps };
  if (amount === undefined) return undefined;
  return { action: TRADE_SIDE.buy, amount, symbols, slippageBps };
}
