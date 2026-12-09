import { completeResult } from "@/features/research/research-result";
import type { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import type { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import { describeRule } from "@/features/strategies/rules/spec";

import { backtestStateOf, findingsOf, rulesOf, stocksOf } from "./version-card";

// Every backtest a strategy ran, each its own version with its own result, report and notebook. Running it again adds one; none is
// written over. They are numbered in the order they ran, across every version of the rules, so "backtest 3" is the same run wherever it
// is shown. Research is not here: a strategy has one, shared by all of them.

type Stored = Parameters<typeof completeResult>[0];

const oldestFirst = (runs: ResearchRun[]) =>
  [...runs].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

// The notebook the run printed its backtest in. Each run is given a fresh one, so this is the run's own.
function notebookOf(run: ResearchRun) {
  if (!run.result) return undefined;
  return completeResult(run.result as unknown as Stored).notebook?.url;
}

// The rules and stocks a run tested, in the words the rules version cards use, so a backtest and its report say what they were run on
function testedOn(run: ResearchRun, versions: StrategyVersion[]) {
  const tested = versions.find(each => each.version === run.version);
  if (!tested) return { rules: [], stocks: [] };
  return { rules: rulesOf(tested).map(describeRule), stocks: stocksOf(tested) };
}

// One line of the list: which run it is, the rules version it tested and those rules, how it stands and what it found
function describeBacktest(
  run: ResearchRun,
  number: number,
  versions: StrategyVersion[],
  shownId?: string
) {
  const findings = findingsOf(run);
  return {
    id: run.id,
    number,
    version: run.version,
    ...testedOn(run, versions),
    state: backtestStateOf(run),
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString(),
    notebookUrl: notebookOf(run),
    verdict: findings?.verdict,
    headline: findings?.headline,
    isShown: run.id === shownId,
  };
}

/// The run the strategy shows when none is picked: the latest of the rules version it is on
export function findShownRun(runs: ResearchRun[], version: number) {
  const ofVersion = runs.filter(run => run.version === version);
  return oldestFirst(ofVersion).at(-1);
}

/// Every backtest, newest first
export function buildBacktestList(
  runs: ResearchRun[],
  versions: StrategyVersion[],
  shownId?: string
) {
  const described = oldestFirst(runs).map((run, index) =>
    describeBacktest(run, index + 1, versions, shownId)
  );
  return described.reverse();
}

/// One backtest whole, with the result and report it was kept with, or nothing when the strategy has no such run
export function buildBacktest(
  runs: ResearchRun[],
  versions: StrategyVersion[],
  runId: string
) {
  const ordered = oldestFirst(runs);
  const index = ordered.findIndex(run => run.id === runId);
  const run = ordered[index];
  if (!run) return undefined;
  return {
    ...describeBacktest(run, index + 1, versions),
    // Completed as the record's own result is, so it reads the same in the panels
    result: run.result
      ? completeResult(run.result as unknown as Stored)
      : undefined,
    report: run.report,
    orders: run.orders,
  };
}
