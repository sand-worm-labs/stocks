"use client";

import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { DialogClose } from "@/components/ui/dialog";
import {
  tradeError,
  useWalletTrade,
} from "@/hooks/scaffold-eth/use-wallet-trade";
import { useTradeQuote } from "@/hooks/use-trade-quote";
import type {
  WalletTradePlan,
  WalletTradeRequest,
} from "@/lib/strategies/client";

import { QuoteLines } from "./QuoteLines";
import { WalletTradeButton } from "./WalletTradeButton";

type WalletTradeFooterProps = {
  strategyId: string;
  // What to trade, or nothing while what was typed doesn't make a trade
  request: WalletTradeRequest | undefined;
  label: string;
  intent?: "dark" | "danger";
  // What to say once it is done
  done: (plan: WalletTradePlan) => string;
  // What follows a trade that went through. Not onClose, which also runs when nothing was traded
  onDone?: () => void;
  // Closes the dialog: once the trade is done, or to let the wallet's own window be used
  onClose: () => void;
};

// The foot of a dialog that trades from the wallet: what the pools quote, and the button that has the wallet sign it
export function WalletTradeFooter({
  strategyId,
  request,
  label,
  intent,
  done,
  onDone,
  onClose,
}: WalletTradeFooterProps) {
  const quote = useTradeQuote(strategyId, request);
  const { trade, step } = useWalletTrade(strategyId);

  const confirm = async () => {
    if (!quote.request) return;
    try {
      const plan = await trade(quote.request);
      toast.success(done(plan), {
        description: "Traded from your wallet on Base Sepolia.",
      });
      onClose();
      onDone?.();
    } catch (error) {
      toast.error("Couldn't trade", { description: tradeError(error) });
    }
  };

  return (
    <>
      <QuoteLines
        {...quote}
        strategyId={strategyId}
        onWaiting={() => {
          onClose();
          onDone?.();
        }}
      />
      <p className="text-ink-400 text-xs leading-5">
        Real test USDC on Base Sepolia, signed by your wallet. The network fee
        takes a little test ETH.
      </p>
      <div className="flex justify-end gap-2">
        <DialogClose
          className={buttonVariants({ intent: "outline", size: "compact" })}
        >
          Cancel
        </DialogClose>
        <WalletTradeButton
          label={label}
          step={step}
          intent={intent}
          disabled={!quote.plan}
          onClick={confirm}
          onConnect={onClose}
        />
      </div>
    </>
  );
}
