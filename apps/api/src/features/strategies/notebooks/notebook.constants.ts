// The notebooks a strategy has in Sandworm, each for one thing
export const NOTEBOOK_KINDS = [
  "research",
  "backtest",
  "report",
  "sources",
] as const;

export type NotebookKind = (typeof NOTEBOOK_KINDS)[number];

export const NOTEBOOK_TITLE: Record<NotebookKind, string> = {
  research: "Research",
  backtest: "Backtest",
  report: "Report",
  sources: "Sources",
};

// Sandworm has no folders: a folder is a notebook that holds others
export const FOLDER = "folder";

// Research, a backtest and a report are about one version's rules and stocks, so each version has its own. Sources are not: a page
// read for one version is still a page read, so every link found is kept in one Sources notebook that only grows, with the folder.
export const SHARED_VERSION = 0;
const PER_VERSION: ReadonlySet<string> = new Set([
  "research",
  "backtest",
  "report",
]);

/// The version a notebook of this kind is kept under
export const notebookVersionOf = (kind: string, version: number) =>
  PER_VERSION.has(kind) ? version : SHARED_VERSION;

/// The notebook's title in the folder: a version's own notebooks say which version they are for, from the second on
export const notebookTitleOf = (kind: NotebookKind, version: number) => {
  const title = NOTEBOOK_TITLE[kind];
  const isFirst = version <= 1;
  if (!PER_VERSION.has(kind) || isFirst) return title;
  return `v${version} · ${title}`;
};
