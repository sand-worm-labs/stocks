"use client";

import { useState } from "react";

import { buttonVariants } from "@/components/Button/Button";

import { VaultBuyDialog } from "./VaultBuyDialog";

type WaitForRulesAskProps = {
  strategyId: string;
  amount: number;
  reason: string;
  onDone?: () => void;
};

// A buy the rules allow only later can't be made now, but can wait for them in the strategy's vault: this says so, and opens the window
// that does it
export function WaitForRulesAsk({
  strategyId,
  amount,
  reason,
  onDone,
}: WaitForRulesAskProps) {
  const [isOpen, setOpen] = useState(false);

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-xl bg-sky-50 p-3 text-[13px] leading-5 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
    >
      <p>{reason}</p>
      <p className="font-medium">
        It can&apos;t buy right now, but it can wait: put the cash in the
        strategy&apos;s vault and it buys as soon as your rules allow.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonVariants({ intent: "outline", size: "compact" })}
      >
        Buy when my rules allow
      </button>
      <VaultBuyDialog
        strategyId={strategyId}
        amount={amount}
        reason={reason}
        open={isOpen}
        onOpenChange={setOpen}
        onDone={onDone}
      />
    </div>
  );
}
