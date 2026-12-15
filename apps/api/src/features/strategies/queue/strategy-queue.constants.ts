import { RESEARCH_DEADLINE_MS } from "@/features/strategies/lifecycle/strategy-lifecycle";

// The work a strategy's queue runs, one at a time
export type QueuedWork =
  | "chat"
  | "confirmed step"
  | "answered questions"
  | "edit"
  | "research"
  | "design";

// How long each kind may hold the queue before the next in line goes on. The agent's work has no time limit, only a limit on
// its tokens, so it holds the queue until it answers or the person stops it. Research, its backtest and its report have their
// own deadline, after which the run is marked as failed.
export const QUEUE_LIMIT_MS: Partial<Record<QueuedWork, number>> = {
  research: RESEARCH_DEADLINE_MS,
};
