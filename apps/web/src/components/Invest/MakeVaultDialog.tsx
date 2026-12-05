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
import { useWalletCalls } from "@/hooks/scaffold-eth/use-wallet-calls";
import { tradeError } from "@/hooks/scaffold-eth/use-wallet-trade";
import { createVault, planVault } from "@/lib/invest/client";
import { headerIconButtonClassName } from "@/styles/interactive";
import type { OwnStrategy, VaultPlan } from "@/types/invest";

import { ConnectToInvest } from "./ConnectToInvest";
import { VaultTerms } from "./VaultTerms";

const MAIN = buttonVariants({
  intent: "primary",
  size: "compact",
  className: "h-11 gap-2 disabled:opacity-50",
});

// A private vault is looked over first: what it holds and which rules the contract keeps, then the wallet signs
export function MakeVaultDialog({
  strategy,
  onClose,
  onMade,
}: {
  strategy: OwnStrategy;
  onClose: () => void;
  onMade: () => void;
}) {
  const { run, step, isSending, address } = useWalletCalls();
  const [plan, setPlan] = useState<VaultPlan>();
  const [isChecking, setIsChecking] = useState(false);
  const strategyId = strategy.id;

  const check = async () => {
    if (!address) return;
    setIsChecking(true);
    try {
      setPlan(await planVault({ wallet: address, strategyId }));
    } catch (error) {
      toast.error("It can't be a vault yet", {
        description: tradeError(error),
      });
    }
    setIsChecking(false);
  };

  const make = async () => {
    try {
      await run(
        wallet => planVault({ wallet, strategyId }),
        (hash, wallet) => createVault({ wallet, strategyId, hash })
      );
      toast.success("Your vault is made. It shows here in a minute or so");
      onMade();
      onClose();
    } catch (error) {
      toast.error("It wasn't made", { description: tradeError(error) });
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-[440px] *:shrink-0">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle>Private vault for {strategy.name}</DialogTitle>
            <DialogDescription>
              A contract on Base Sepolia that only your wallet can put money
              into or take it out of
            </DialogDescription>
          </div>
          <DialogClose aria-label="Close" className={headerIconButtonClassName}>
            <PiX size={18} aria-hidden="true" />
          </DialogClose>
        </div>

        {plan && <VaultTerms plan={plan} holder="vault" />}

        {!address && <ConnectToInvest />}
        {address && !plan && (
          <button
            type="button"
            onClick={check}
            disabled={isChecking}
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
            onClick={make}
            disabled={isSending}
            aria-busy={isSending}
            className={MAIN}
          >
            {isSending && (
              <PiCircleNotch aria-hidden="true" className="animate-spin" />
            )}
            {step ?? "Make the vault"}
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
