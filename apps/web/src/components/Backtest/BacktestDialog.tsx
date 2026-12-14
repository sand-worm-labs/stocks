"use client";

import { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { getErrorMessage, readTestPlan } from "@/lib/strategies/client";
import type { TestPlan } from "@/types/backtest-plan";

import { BacktestForm } from "./BacktestForm";

type BacktestDialogProps = {
  id: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  // Told once the backtest is running
  onStarted: () => void;
};

// The plan is read each time the card opens, as the rules may have changed since. It is mounted only while the card is open.
function PlanLoader({ id, onStarted }: { id: string; onStarted: () => void }) {
  const [plan, setPlan] = useState<TestPlan>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    readTestPlan(id)
      .then(setPlan)
      .catch((problem: unknown) => setError(getErrorMessage(problem)));
  }, [id]);

  if (error) return <p className="text-sm">{error}</p>;
  if (!plan)
    return (
      <p role="status" className="text-ink-400 text-sm">
        Reading your strategy…
      </p>
    );
  if (!plan.mode)
    return (
      <p className="text-sm">A backtest can&apos;t be started right now.</p>
    );
  return <BacktestForm id={id} plan={plan} onStarted={onStarted} />;
}

// What a backtest will run with, said before it runs: the standard settings with a reason each, and all of them for who wants to change one
export function BacktestDialog({
  id,
  isOpen,
  onOpenChange,
  onStarted,
}: BacktestDialogProps) {
  const started = () => {
    onOpenChange(false);
    onStarted();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="flex flex-col gap-1">
          <DialogTitle>Before I test this</DialogTitle>
          <DialogDescription>
            The standard settings are filled in. Change any you like.
          </DialogDescription>
        </div>
        <PlanLoader id={id} onStarted={started} />
      </DialogContent>
    </Dialog>
  );
}
