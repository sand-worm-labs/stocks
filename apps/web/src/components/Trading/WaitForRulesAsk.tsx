"use client";

import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { useVaultBuy } from "@/hooks/use-vault-buy";
import { formatAmount } from "@/lib/format";
import { getErrorMessage } from "@/lib/strategies/client";

type WaitForRulesAskProps = {
  strategyId: string;
  amount: number;
  reason: string;
  onDone?: () => void;
};

// A buy the rules allow only later can't be made now, but can wait for them in the strategy's vault: the cash goes in now, and the vault
// buys as soon as the rules allow. Said in two lines and done from here, so the person isn't sent to another window to do it.
export function WaitForRulesAsk({
  strategyId,
  amount,
  reason,
  onDone,
}: WaitForRulesAskProps) {
  const { putIn, step, isBusy, address } = useVaultBuy(strategyId);
  const usdc = `${formatAmount(amount)} USDC`;

  const confirm = async () => {
    try {
      await putIn(amount);
      toast.success(`${usdc} is in the strategy's vault`, {
        description: "It buys as soon as your rules allow.",
      });
      onDone?.();
    } catch (error) {
      toast.error("Couldn't put it in the vault", {
        description: getErrorMessage(error).split("\n")[0],
      });
    }
  };

  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-xl bg-sky-50 p-3 text-[13px] leading-5 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
    >
      <p>{reason}.</p>
      <p className="opacity-80">
        It can wait in the strategy&apos;s vault and buy as soon as your rules
        allow. You can take the cash out any time.
      </p>
      {step && <p role="status">{step}</p>}
      <button
        type="button"
        disabled={isBusy || !address}
        onClick={() => void confirm()}
        className={buttonVariants({
          size: "compact",
          className: "self-start",
        })}
      >
        {address ? `Put ${usdc} in the vault` : "Sign in first"}
      </button>
    </div>
  );
}
