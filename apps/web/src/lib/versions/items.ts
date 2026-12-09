import type {
  BacktestLine,
  VersionCard,
  VersionItemProps,
} from "@/types/versions";

import {
  canGoTo,
  describeBacktest,
  describeChanges,
  formatVersionDay,
} from "./describe";

// Rules, backtests and reports are all versions, drawn with the one card. These say what goes on it for each.

export type VersionKind = "rules" | "backtest" | "report";

// The words that differ between the kinds, everything else being the same
export const VERSION_WORDS: Record<
  VersionKind,
  { title: string; note: string; move: string }
> = {
  rules: {
    title: "Version",
    note: "Changing the rules or stocks after a backtest starts a new version. Nothing is deleted: each version keeps its research, backtest and report, and every source stays in one place.",
    move: "Use this version",
  },
  backtest: {
    title: "Backtest",
    note: "Running the backtest again adds a new one. Nothing is written over: each keeps its report and its own notebook, in the strategy's folder.",
    move: "Show this backtest",
  },
  report: {
    title: "Report",
    note: "Each backtest has its own report. Running it again adds a new one, and none is written over.",
    move: "Show this report",
  },
};

const NOTEBOOK_LINKS = [
  ["research", "Research"],
  ["backtest", "Backtest"],
  ["report", "Report"],
] as const;

type Move = { label: string; isBusy: boolean; onMove: () => void };

/// A version of the rules: its stocks and rules, what changed from the one before, what its backtest found and its notebooks
export function toRuleItem(
  card: VersionCard,
  isTrading: boolean,
  move: Move
): VersionItemProps {
  const links = NOTEBOOK_LINKS.flatMap(([kind, label]) => {
    const url = card.notebooks[kind];
    return url ? [{ label, url }] : [];
  });
  const report = card.hasReport ? " · Report" : "";
  return {
    label: `v${card.version}`,
    isCurrent: card.isCurrent,
    day: formatVersionDay(card.createdAt),
    status: `${describeBacktest(card.backtest)}${report}`,
    stocks: card.stocks,
    rules: card.rules,
    changes: describeChanges(card),
    findings: card.findings,
    links,
    move: canGoTo(card, isTrading) ? move : undefined,
  };
}

/// A backtest, or its report: the rules version it tested and those rules, what it found and its own notebook
export function toRunItem(
  line: BacktestLine,
  isShown: boolean,
  move: Move
): VersionItemProps {
  return {
    label: `v${line.number}`,
    isCurrent: isShown,
    day: formatVersionDay(line.startedAt),
    status: `${describeBacktest(line.state)} · rules v${line.version}`,
    stocks: line.stocks,
    rules: line.rules,
    findings: line,
    links: line.notebookUrl
      ? [{ label: "Notebook", url: line.notebookUrl }]
      : [],
    move: isShown ? undefined : move,
  };
}
