import { isMissingSettings } from "@/features/strategies/brief/follow-up";
import { listSymbols } from "@/features/strategies/language/evaluate";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { MOST_SUGGESTIONS } from "../agent.constants";
import { NEXT_STEP, SAME_AS_STEP } from "./conversation.constants";

// What has been written for a strategy so far
export type Written = { hasResearch: boolean; hasReport: boolean };

// Rules can't be built on until the person has said what to invest in and chosen their settings
const isStillBeingSetUp = (record: StrategyRecord) =>
  record.stage === "rules" &&
  (isMissingSettings(record) || !listSymbols(record.strategy.root).length);

/// What is left to do before buying, in order: research, backtest, report. Any of them can be skipped, so a step is offered
/// without waiting for every one before it. Buying has the page's own button.
export function nextStepsOf(
  record: StrategyRecord,
  { hasResearch, hasReport }: Written
): string[] {
  if (record.status !== "draft") return [];
  // Nothing is offered while the rules are being written or the backtest is running
  if (record.stage !== "rules" && record.stage !== "ready") return [];
  if (isStillBeingSetUp(record)) return [];

  const hasBacktest = Boolean(record.research?.result);
  // The backtest is not pushed before the research, and starts only while the rules are still open
  const canBacktest = hasResearch && !hasBacktest && record.stage === "rules";
  const canReport = !hasReport && (hasResearch || hasBacktest);

  const steps: string[] = [];
  if (!hasResearch) steps.push(NEXT_STEP.research);
  if (canBacktest) steps.push(NEXT_STEP.backtest);
  if (canReport) steps.push(NEXT_STEP.report);
  return steps;
}

/// The next steps first, then what else was suggested, leaving out another wording of a step already there
export function withNextSteps(steps: string[], suggestions: string[]) {
  const repeats = SAME_AS_STEP.filter(({ step }) => steps.includes(step));
  const others = suggestions.filter(
    suggestion => !repeats.some(({ wording }) => wording.test(suggestion))
  );
  const all = [...new Set([...steps, ...others])];
  return all.slice(0, MOST_SUGGESTIONS);
}
