import { PiCircleNotch } from "react-icons/pi";

import type { WorkspacePhase } from "@/types/ui";

type NoBacktestProps = { phase: WorkspacePhase; isStopped: boolean };

function describeNoBacktest({ phase, isStopped }: NoBacktestProps) {
  if (phase === "rules")
    return "No backtest yet. Run backtest, at the top, locks your rules and tests them on past prices.";
  if (isStopped) return "The backtest stopped. The chat says why.";
  if (phase === "researching")
    return "Waiting for the backtest. Its progress is shown in the chat.";
  return "There is no backtest to show.";
}

// What the Backtest tile says while it has no results. It has no button of its own: running one is the title bar's.
export function NoBacktest({ phase, isStopped }: NoBacktestProps) {
  const isRunning = phase === "researching" && !isStopped;

  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      {isRunning && (
        <PiCircleNotch
          aria-hidden="true"
          size={20}
          className="text-ink-400 animate-spin"
        />
      )}
      <p className="text-ink-400 text-sm">
        {describeNoBacktest({ phase, isStopped })}
      </p>
    </div>
  );
}
