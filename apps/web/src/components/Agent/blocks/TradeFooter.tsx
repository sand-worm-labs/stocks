"use client";

import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { GetTestUsdcButton } from "@/components/scaffold-eth/GetTestUsdcButton";
import { QuoteLines } from "@/components/Trading/QuoteLines";
import { WalletTradeButton } from "@/components/Trading/WalletTradeButton";
import { DEFAULT_SLIPPAGE, TRADE_CHAIN } from "@/constants/trade";
import {
  tradeError,
  useWalletTrade,
} from "@/hooks/scaffold-eth/use-wallet-trade";
import { useWalletUsdc } from "@/hooks/scaffold-eth/useWalletUsdc";
import { useTradeQuote } from "@/hooks/use-trade-quote";
import { TRADE_SIDE } from "@/lib/money/trade.constants";
import { toWalletRequest } from "@/lib/trade/wallet-request";
import { cn } from "@/lib/utils";
import type { WalletTrade } from "@/types/agent";

import { useAgent } from "../AgentContext";

type TradeFooterProps = {
  messageId: string;
  trade: WalletTrade;
  confirmLabel: string;
  strategyId: string;
};

// The end of a card that asks for a trade: today's quote from the pools, and one button that opens the wallet. The card is only closed once
// the wallet has signed and the trade is kept, so a trade the person walks away from stays there to come back to.
export function TradeFooter({
  messageId,
  trade,
  confirmLabel,
  strategyId,
}: TradeFooterProps) {
  const { decide } = useAgent();
  const { chain, reading } = useWalletUsdc();
  const request = toWalletRequest(trade, Math.round(DEFAULT_SLIPPAGE * 10_000));
  const quote = useTradeQuote(strategyId, request);
  const { trade: sign, step, isTrading } = useWalletTrade(strategyId);

  const balance = typeof reading === "object" ? reading.balance : undefined;
  const isBuy = trade.action === TRADE_SIDE.buy;
  const isShort =
    isBuy &&
    chain?.id === TRADE_CHAIN.id &&
    balance !== undefined &&
    quote.plan !== undefined &&
    balance < quote.plan.total;

  const handleConfirm = async () => {
    if (!quote.request) return;
    try {
      await sign(quote.request);
    } catch (error) {
      toast.error("Couldn't trade", { description: tradeError(error) });
      return;
    }
    decide?.(messageId, "confirm");
  };

  return (
    <div className="border-border-secondary dark:border-border-tertiary flex flex-col gap-3 border-t px-3 py-2.5">
      <QuoteLines
        plan={quote.plan}
        error={quote.error}
        isLoading={quote.isLoading}
        acceptThinPool={quote.acceptThinPool}
        strategyId={strategyId}
        waitingAmount={quote.waitingAmount}
      />
      {isShort && (
        <p className="text-error flex flex-wrap items-center justify-between gap-2 text-[13px]">
          Not enough USDC in your wallet.
          <GetTestUsdcButton />
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <WalletTradeButton
          label={confirmLabel}
          step={step}
          disabled={!quote.plan || isShort}
          onClick={handleConfirm}
        />
        <button
          type="button"
          disabled={isTrading}
          onClick={() => decide?.(messageId, "cancel")}
          className={cn(
            buttonVariants({ intent: "outline", size: "compact" }),
            "disabled:opacity-50"
          )}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
