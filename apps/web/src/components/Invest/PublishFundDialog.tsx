"use client";

import { useState } from "react";
import { PiCircleNotch, PiX } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWalletCalls } from "@/hooks/use-wallet-calls";
import { tradeError } from "@/hooks/use-wallet-trade";
import { planFund, publishFund } from "@/lib/invest/client";
import { headerIconButtonClassName } from "@/styles/interactive";
import type { FundPlan, OwnStrategy } from "@/types/invest";

import { ConnectToInvest } from "./ConnectToInvest";

const MAIN = buttonVariants({
  intent: "primary",
  size: "compact",
  className: "h-11 gap-2 disabled:opacity-50",
});

// Publishing is looked over first: what others will see and which rules the contract holds to, then the wallet signs
export function PublishFundDialog({
  strategy,
  onClose,
  onPublished,
}: {
  strategy: OwnStrategy;
  onClose: () => void;
  onPublished: () => void;
}) {
  const { run, step, isSending, address } = useWalletCalls();
  const [symbol, setSymbol] = useState("");
  const [plan, setPlan] = useState<FundPlan>();
  const [isChecking, setIsChecking] = useState(false);
  const isSymbolValid = /^[A-Za-z0-9]{2,11}$/.test(symbol);
  const strategyId = strategy.id;

  const check = async () => {
    if (!address) return;
    setIsChecking(true);
    try {
      setPlan(await planFund({ wallet: address, strategyId, symbol }));
    } catch (error) {
      toast.error("It can't be a fund yet", { description: tradeError(error) });
    }
    setIsChecking(false);
  };

  const publish = async () => {
    try {
      await run(
        wallet => planFund({ wallet, strategyId, symbol }),
        (hash, wallet) => publishFund({ wallet, strategyId, symbol, hash })
      );
      toast.success("Published. Others can invest in it now");
      onPublished();
      onClose();
    } catch (error) {
      toast.error("It wasn't published", { description: tradeError(error) });
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-[440px] *:shrink-0">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle>Publish {strategy.name}</DialogTitle>
            <DialogDescription>
              Everyone here will see its name and stocks, and can invest
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close" className={headerIconButtonClassName}>
            <PiX size={18} aria-hidden="true" />
          </DialogClose>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Fund symbol</span>
          <input
            value={symbol}
            maxLength={11}
            onChange={event => {
              setSymbol(event.target.value.toUpperCase());
              setPlan(undefined);
            }}
            placeholder="CHIPS"
            className="bg-inputBg border-border-secondary dark:border-border-tertiary h-12 rounded-xl border px-4 outline-none"
          />
        </label>

        {plan && (
          <div className="bg-hover-bg flex flex-col gap-1.5 rounded-2xl p-4 text-sm dark:bg-white/5">
            <p>
              {plan.stocks.join(", ")} in equal parts, up to {plan.mostUsdc}{" "}
              test USDC in all.
            </p>
            {plan.notCarried.length > 0 && (
              <p className="font-medium">
                Not held to by the fund: {plan.notCarried.join(", ")}.
              </p>
            )}
            <p className="text-ink-400">
              Its stocks and rules can never be changed.
            </p>
          </div>
        )}

        {!address && <ConnectToInvest />}
        {address && !plan && (
          <button
            type="button"
            onClick={check}
            disabled={!isSymbolValid || isChecking}
            className={MAIN}
          >
            {isChecking && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            Look it over
          </button>
        )}
        {address && plan && (
          <button
            type="button"
            onClick={publish}
            disabled={isSending}
            aria-busy={isSending}
            className={MAIN}
          >
            {isSending && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            {step ?? "Publish"}
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
