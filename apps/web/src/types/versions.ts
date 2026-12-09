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
