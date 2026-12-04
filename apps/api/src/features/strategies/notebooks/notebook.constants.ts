// The notebooks a strategy has in Sandworm, each for one thing
export const NOTEBOOK_KINDS = ["research", "backtest", "report"] as const;

export type NotebookKind = (typeof NOTEBOOK_KINDS)[number];

export const NOTEBOOK_TITLE: Record<NotebookKind, string> = {
  research: "Research",
  backtest: "Backtest",
  report: "Report",
};

// Sandworm has no folders: a folder is a notebook that holds others
export const FOLDER = "folder";
