"use client";

import { useState } from "react";

import { buttonVariants } from "@/components/Button/Button";
import { WalletTradeFooter } from "@/components/Trading/WalletTradeFooter";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatAmount, formatCount } from "@/lib/format";
import { needsSignature } from "@/lib/strategies/delete-many";
import { TRASH_DAYS } from "@/lib/strategies/manage";
import type { Portfolio } from "@/types/portfolios";

import { useDeleteStrategies } from "./useDeleteStrategies";

type DeleteStrategiesDialogProps = {
  // What was asked to be deleted, as it was when asked
  portfolios: Portfolio[];
  onClose: () => void;
  // Once they have been dealt with, as against the dialog being dismissed
  onDone?: () => void;
};

const joinNames = (portfolios: Portfolio[]) =>
  portfolios.map(({ name }) => name).join(", ");

// Confirms deleting one strategy or several. One alone whose sale the wallet signs is sold here; among others it is left out.
export function DeleteStrategiesDialog({
  portfolios,
  onClose,
  onDone,
}: DeleteStrategiesDialogProps) {
  const deleteStrategies = useDeleteStrategies();
  const [isDeleting, setDeleting] = useState(false);

  const [first] = portfolios;
  const isOne = portfolios.length === 1;
  const signed = isOne && first && needsSignature(first) ? first : undefined;
  const targets = signed
    ? [signed]
    : portfolios.filter(portfolio => !needsSignature(portfolio));
  const leftOut = portfolios.filter(portfolio => !targets.includes(portfolio));
  const live = targets.filter(({ status }) => status === "live");
  const title =
    isOne && first ? first.name : formatCount(targets.length, "strategy");
  const confirmLabel = live.length ? "Sell and delete" : "Move to trash";

  const remove = async () => {
    setDeleting(true);
    await deleteStrategies(targets);
    onDone?.();
    onClose();
  };

  return (
    <Dialog open onOpenChange={isOpen => !isOpen && !isDeleting && onClose()}>
      <DialogContent aria-label="Delete strategies" className="max-w-[480px]">
        <DialogTitle>Delete {title}?</DialogTitle>
        <DialogDescription>
          Kept in the trash for {TRASH_DAYS} days, with chats and activity, and
          can be put back. Shared report links stop working. Research notebooks
          stay in your Sandworm workspace.
        </DialogDescription>
        {!isOne && (
          <p className="text-ink-200 max-h-32 overflow-y-auto text-sm leading-6">
            {joinNames(targets)}
          </p>
        )}
        {live.length > 0 && (
          <p className="text-ink-100 text-sm leading-6">
            <strong>Live, so closed first:</strong> {joinNames(live)}.
            Everything held is sold at today&apos;s prices, with the swap fee.
            The sale can&apos;t be undone.
          </p>
        )}
        {leftOut.length > 0 && (
          <p className="text-ink-400 text-sm leading-6">
            <strong>Left out:</strong> {joinNames(leftOut)}. Your wallet has to
            sign the sale, so delete each with its own trash button.
          </p>
        )}
        {signed ? (
          <WalletTradeFooter
            strategyId={signed.id}
            request={{ action: "close" }}
            label="Sell and delete"
            intent="danger"
            done={({ total }) =>
              `${signed.name} is closed. ${formatAmount(total)} USDC is in your wallet`
            }
            // Sold and closed by now, so there is only the trash left to do
            onDone={() =>
              void deleteStrategies([{ ...signed, status: "closed" }])
            }
            onClose={onClose}
          />
        ) : (
          <div className="flex justify-end gap-2">
            <DialogClose
              className={buttonVariants({ intent: "outline", size: "compact" })}
            >
              Cancel
            </DialogClose>
            <button
              type="button"
              onClick={remove}
              disabled={isDeleting || targets.length === 0}
              className={buttonVariants({
                intent: "danger",
                size: "compact",
                className: "disabled:opacity-60",
              })}
            >
              {isDeleting ? "Deleting…" : confirmLabel}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
