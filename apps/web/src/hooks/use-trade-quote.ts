"use client";

import { useEffect, useState } from "react";

import { useWallet } from "@/components/scaffold-eth/WalletContext";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import {
  ApiError,
  getErrorMessage,
  planWalletTrade,
  type WalletTradePlan,
  type WalletTradeRequest,
} from "@/lib/strategies/client";

// A pause after the last change, so typing an amount doesn't ask for a price at every key
const TYPING_PAUSE_MS = 400;

const THIN_POOL = "thin-pool";
// A buy the rules allow only later, which can wait for them in the strategy's vault
const WAITS_FOR_RULES = "waits-for-rules";

type Quote = {
  for: string;
  plan?: WalletTradePlan;
  error?: string;
  isThinPool?: boolean;
  waitsForRules?: boolean;
};

// What a trade would do at the pools' prices now. Nothing is asked without a request or a wallet. The `request` it gives back is the one
// quoted, with the person's yes to a thin pool in it, and is the one to trade.
export function useTradeQuote(
  strategyId: string,
  asked: WalletTradeRequest | undefined
) {
  const { address } = useWallet("now");
  const [isThinPoolAccepted, setThinPoolAccepted] = useState(false);
  const request =
    asked?.action === TRADE_SIDE.buy && isThinPoolAccepted
      ? { ...asked, buyThinPool: true }
      : asked;
  // The request is made anew on every render, so its words are what says whether it changed
  const key =
    request && address
      ? JSON.stringify({ ...request, wallet: address })
      : undefined;
  const [quote, setQuote] = useState<Quote>();

  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      // Made from the request itself a few lines up, so it reads back as one
      planWalletTrade(
        strategyId,
        JSON.parse(key) as WalletTradeRequest & { wallet: string }
      )
        .then(plan => isCurrent && setQuote({ for: key, plan }))
        .catch((error: unknown) => {
          if (!isCurrent) return;
          const code = error instanceof ApiError ? error.code : undefined;
          setQuote({
            for: key,
            error: getErrorMessage(error),
            isThinPool: code === THIN_POOL,
            waitsForRules: code === WAITS_FOR_RULES,
          });
        });
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [strategyId, key]);

  const current = quote && quote.for === key ? quote : undefined;
  return {
    plan: current?.plan,
    error: current?.error,
    isLoading: Boolean(key) && !current,
    request,
    // The amount that can wait in the vault, while only rules that may allow it later stand in the way
    waitingAmount:
      current?.waitsForRules && request?.action === TRADE_SIDE.buy
        ? request.amount
        : undefined,
    // Offered only while the thin pool is what stands in the way
    acceptThinPool: current?.isThinPool
      ? () => setThinPoolAccepted(true)
      : undefined,
  };
}
