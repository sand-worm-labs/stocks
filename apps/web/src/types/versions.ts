import type { ResearchResult } from "@/lib/research/result";

// A strategy's versions as the API gives them (GET /strategies/:id/versions). Each set of rules and stocks that was researched is one
// version, kept whole; the Sources notebook is shared by all of them.

export type BacktestState = "none" | "running" | "ready" | "failed";

export type VersionCard = {
  version: number;
  isCurrent: boolean;
  createdAt: string;
  stocks: string[];
  rules: string[];
  budget: number;
  // What changed from the version before it; missing on the first
  changes?: { added: string[]; removed: string[]; rules: string[] };
  backtest: BacktestState;
  findings?: {
    headline: string;
    verdict?: string;
    metrics: { label: string; value: string }[];
    sources: number;
    isExample: boolean;
  };
  hasReport: boolean;
  notebooks: { research?: string; backtest?: string; report?: string };
};

export type Versions = {
  current: number;
  // The one Sources notebook every version adds to
  sources?: string;
  // Newest first
  versions: VersionCard[];
};

// Every backtest a strategy ran, as the API gives them (GET /strategies/:id/backtests). Each is its own version, numbered in the order they
// ran, with its own notebook and report; none is ever written over.
export type BacktestLine = {
  id: string;
  number: number;
  // The version of the rules it tested
  version: number;
  // The rules and stocks it was run on, so a backtest and its report say what they tested
  rules: string[];
  stocks: string[];
  state: BacktestState;
  startedAt: string;
  finishedAt?: string;
  notebookUrl?: string;
  verdict?: string;
  headline?: string;
  // The one the page shows when none is picked
  isShown: boolean;
};

export type Backtests = { backtests: BacktestLine[] };

// One backtest whole (GET /strategies/:id/backtests/:runId), to read an earlier one as it was
export type Backtest = BacktestLine & { result?: ResearchResult };

// What one version's card shows, the same for rules, backtests and reports
export type VersionLink = { label: string; url: string };

export type VersionItemProps = {
  label: string;
  isCurrent: boolean;
  day: string;
  // How it stands, on the right of its first line
  status: string;
  stocks: string[];
  rules: string[];
  // What changed from the one before, when it is said
  changes?: string;
  findings?: {
    headline?: string;
    verdict?: string;
    metrics?: { label: string; value: string }[];
  };
  links: VersionLink[];
  // The button that moves to it, when it can be moved to
  move?: { label: string; isBusy: boolean; onMove: () => void };
};
