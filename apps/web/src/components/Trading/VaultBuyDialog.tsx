"use client";

import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useVaultBuy } from "@/hooks/use-vault-buy";
import { formatAmount } from "@/lib/format";
import { getErrorMessage } from "@/lib/strategies/client";

type VaultBuyDialogProps = {
  strategyId: string;
  amount: number;
  // What the rules are waiting for, in their own words
  reason: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
};

// A buy the strategy's rules allow only later is made through its vault: the cash goes in now, and the vault buys each stock as soon as
// its rule allows, some at once and the rest when their rules do. A window of its own, so it is never mistaken for a buy that happens now.
export function VaultBuyDialog({
  strategyId,
  amount,
  reason,
  open,
  onOpenChange,
  onDone,
}: VaultBuyDialogProps) {
  const { putIn, step, isBusy, address } = useVaultBuy(strategyId);
  const usdc = `${formatAmount(amount)} USDC`;

  const confirm = async () => {
    try {
      await putIn(amount);
      toast.success(`${usdc} is in the strategy's vault`, {
        description: "It buys each stock as soon as your rules allow.",
      });
      onOpenChange(false);
      onDone?.();
    } catch (error) {
      toast.error("Couldn't put it in the vault", {
        description: getErrorMessage(error).split("\n")[0],
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => !isBusy && onOpenChange(next)}>
      <DialogContent
        aria-label="Buy when your rules allow"
        className="max-w-[480px] gap-4"
      >
        <DialogTitle>Buy when your rules allow</DialogTitle>
        <DialogDescription>{reason}</DialogDescription>

        <ul className="text-ink-200 flex list-disc flex-col gap-1.5 pl-5 text-sm leading-6">
          <li>
            {usdc} goes from your wallet into this strategy&apos;s vault now.
            The first time, your wallet makes the vault, which only you own.
          </li>
          <li>
            The vault buys each stock as soon as its rule allows: any that are
            allowed now at once, the rest when their rules are met. Until then
            the cash waits in the vault.
          </li>
          <li>
            Every other rule still holds, and you can take your money out of the
            vault whenever you like.
          </li>
        </ul>

        <p className="text-ink-400 text-xs leading-5">
          Real test USDC on Base Sepolia, signed by your wallet. Each step takes
          a little test ETH.
        </p>

        {step && (
          <p role="status" className="text-ink-200 text-[13px]">
            {step}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <DialogClose
            disabled={isBusy}
            className={buttonVariants({ intent: "outline", size: "compact" })}
          >
            Cancel
          </DialogClose>
          <button
            type="button"
            disabled={isBusy || !address}
            onClick={() => void confirm()}
            className={buttonVariants({ size: "compact" })}
          >
            {address ? `Put ${usdc} in the vault` : "Sign in first"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
