"use client";

import { useState } from "react";
import { PiCircleNotch } from "react-icons/pi";
import { toast } from "sonner";

import { buttonVariants } from "@/components/Button/Button";
import { BACKTEST_LABEL } from "@/constants/studio";
import {
  findProblem,
  listRuleChanges,
  startingChoices,
} from "@/lib/backtest/choices";
import { runBacktest } from "@/lib/backtest/run";
import { getErrorMessage } from "@/lib/strategies/client";
import type { TestPlan } from "@/types/backtest-plan";

import { AllSettings } from "./AllSettings";
import { MainSettings } from "./MainSettings";

type BacktestFormProps = {
  id: string;
  plan: TestPlan;
  onStarted: () => void;
};

export function BacktestForm({ id, plan, onStarted }: BacktestFormProps) {
  const [choices, setChoices] = useState(() => startingChoices(plan));
  const [isShowingAll, setIsShowingAll] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const problem = findProblem(choices);
  const { isChanged } = listRuleChanges(plan, choices);
  const isNewVersion = plan.mode === "again" && isChanged;

  const run = async () => {
    setIsStarting(true);
    try {
      await runBacktest(id, plan, choices);
      onStarted();
    } catch (error) {
      toast.error("Couldn't start the backtest", {
        description: getErrorMessage(error),
      });
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={event => {
        event.preventDefault();
        if (!problem) void run();
      }}
    >
      <MainSettings
        plan={plan}
        choices={choices}
        onChange={setChoices}
        isShowingAll={isShowingAll}
      />
      {isShowingAll && (
        <AllSettings plan={plan} choices={choices} onChange={setChoices} />
      )}
      {isNewVersion && (
        <p className="text-ink-400 text-xs">
          You changed a rule, so this becomes a new version. The earlier one
          keeps its backtests.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="submit"
          disabled={isStarting || Boolean(problem)}
          className={buttonVariants({
            intent: "dark",
            size: "compact",
            className: "gap-2 disabled:opacity-60",
          })}
        >
          {isStarting && (
            <PiCircleNotch aria-hidden="true" className="animate-spin" />
          )}
          {BACKTEST_LABEL}
        </button>
        <button
          type="button"
          aria-expanded={isShowingAll}
          onClick={() => setIsShowingAll(!isShowingAll)}
          className={buttonVariants({ intent: "outline", size: "compact" })}
        >
          {isShowingAll ? "Fewer settings" : "All settings"}
        </button>
      </div>
    </form>
  );
}
