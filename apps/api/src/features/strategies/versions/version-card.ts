import { completeResult } from "@/features/research/research-result";
import { getUniverse } from "@/features/strategies/design/universe";
import { describeRuleChanges } from "@/features/strategies/rules/rule-changes";
import { describeRule, type RuleSpec } from "@/features/strategies/rules/spec";
import type { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import type { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import type { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import { SHARED_VERSION } from "@/features/strategies/notebooks/notebook.constants";
import type { Strategy as Spec } from "@/features/strategies/types/strategy.types";

// One card for each version of a strategy: its stocks and rules, what changed from the one before, what its backtest found and the
// notebooks that hold its work. Nothing on a card is worked out again: the numbers are the ones its backtest printed.

const MOST_METRICS = 4;

export type Kept = { version: StrategyVersion; run?: ResearchRun };

export type BacktestState = "none" | "running" | "ready" | "failed";

// Kept as JSON, so these are read as they were written
export const rulesOf = (version: StrategyVersion) =>
  version.rules as unknown as RuleSpec[];
export const stocksOf = (version: StrategyVersion) =>
  getUniverse(version.spec as unknown as Spec);

export function backtestStateOf(run?: ResearchRun): BacktestState {
  if (!run) return "none";
  if (run.error || run.status === "failed") return "failed";
  if (run.status === "ready" && run.result) return "ready";
  return "running";
}

// What its backtest found, when it has finished
export function findingsOf(run?: ResearchRun) {
  if (backtestStateOf(run) !== "ready" || !run?.result) return undefined;
  const result = completeResult(
    run.result as unknown as Parameters<typeof completeResult>[0]
  );
  return {
    headline: result.headline,
    verdict: result.verdict?.label,
    metrics: result.metrics
      .slice(0, MOST_METRICS)
      .map(({ label, value }) => ({ label, value })),
    sources: result.sources.length,
    isExample: result.isExample,
  };
}

// What changed from the version before it, in the words the chat uses for a change of rules
function changesFrom(version: StrategyVersion, before?: StrategyVersion) {
  if (!before) return undefined;
  const was = stocksOf(before);
  const now = stocksOf(version);
  return {
    added: now.filter(symbol => !was.includes(symbol)),
    removed: was.filter(symbol => !now.includes(symbol)),
    rules: describeRuleChanges(rulesOf(before), rulesOf(version)),
  };
}

const notebookOf = (
  notebooks: StrategyNotebook[],
  kind: "research" | "backtest" | "report" | "sources",
  version: number
) => notebooks.find(row => row.kind === kind && row.version === version)?.url;

/// Whether the strategy can go back to a version, and why not when it can't. Only a draft is moved between versions: one that trades
/// does so on the rules it was bought with. A version whose backtest never finished has nothing to go back to.
export function explainCantUse(
  strategy: { status: string; stage: string | null; currentVersion: number },
  target?: Kept
) {
  if (!target) return "There is no such version";
  if (strategy.status !== "draft")
    return "It is trading on the rules it was bought with. Revise it to try other rules";
  if (strategy.stage === "designing" || strategy.stage === "researching")
    return "Wait for the work on it to finish first";
  if (target.version.version === strategy.currentVersion)
    return "It is on that version already";
  const state = backtestStateOf(target.run);
  if (state === "running" || state === "failed")
    return "That version's backtest never finished, so there are no results to go back to";
  return undefined;
}

/// Where a strategy stands once it is on a version: ready to buy with its results, or with its rules to look over when it has none
export const stageOnUse = (target: Kept) =>
  backtestStateOf(target.run) === "ready" ? "ready" : "rules";

/// Every version's card, newest first, and the Sources notebook that all of them share
export function buildVersions(
  kept: Kept[],
  currentVersion: number,
  notebooks: StrategyNotebook[]
) {
  return {
    current: currentVersion,
    sources: notebookOf(notebooks, "sources", SHARED_VERSION),
    versions: buildVersionCards(kept, currentVersion, notebooks),
  };
}

/// The cards of every version, newest first
export function buildVersionCards(
  kept: Kept[],
  currentVersion: number,
  notebooks: StrategyNotebook[]
) {
  const cards = kept.map(({ version, run }, i) => ({
    version: version.version,
    isCurrent: version.version === currentVersion,
    createdAt: version.createdAt.toISOString(),
    stocks: stocksOf(version),
    rules: rulesOf(version).map(describeRule),
    budget: version.budget,
    changes: changesFrom(version, kept[i - 1]?.version),
    backtest: backtestStateOf(run),
    findings: findingsOf(run),
    hasReport: Boolean(run?.report),
    notebooks: {
      research: notebookOf(notebooks, "research", version.version),
      backtest: notebookOf(notebooks, "backtest", version.version),
      report: notebookOf(notebooks, "report", version.version),
    },
  }));
  return cards.toReversed();
}

export type VersionCard = ReturnType<typeof buildVersionCards>[number];
export type Versions = ReturnType<typeof buildVersions>;
