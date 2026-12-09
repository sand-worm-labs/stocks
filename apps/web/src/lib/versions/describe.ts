import type { BacktestState, VersionCard } from "@/types/versions";

// The words a version card says. Kept apart from the card so they can be read and tested without drawing it.

const BACKTEST_WORDS: Record<BacktestState, string> = {
  none: "No backtest",
  running: "Backtest running",
  ready: "Backtested",
  failed: "Backtest didn't finish",
};

export const describeBacktest = (state: BacktestState) => BACKTEST_WORDS[state];

/// What changed from the version before, in one line, or nothing for the first
export function describeChanges({ changes }: Pick<VersionCard, "changes">) {
  if (!changes) return undefined;
  const parts = [
    changes.added.length > 0 && `added ${changes.added.join(", ")}`,
    changes.removed.length > 0 && `removed ${changes.removed.join(", ")}`,
    ...changes.rules,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Same stocks and rules";
}

/// Whether the person can go back to a version: not the current one, not while the strategy trades, and only to one with results or
/// none, as the API allows
export const canGoTo = (
  { isCurrent, backtest }: Pick<VersionCard, "isCurrent" | "backtest">,
  isTrading: boolean
) => !isCurrent && !isTrading && (backtest === "ready" || backtest === "none");

/// The day a version was made, as the card shows it
export const formatVersionDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
