import { RESEARCH_DEADLINE_MS } from "@/features/strategies/lifecycle/strategy-lifecycle";
import { AGENT_APP_WAIT_MS } from "@/infrastructure/agent-app/agent-app.constants";

// The work a strategy's queue runs, one at a time
export type QueuedWork =
  | "chat"
  | "confirmed step"
  | "answered questions"
  | "edit"
  | "research"
  | "design";

// A minute past the agent's own wait, so the agent says it ran out of time and the queue only steps in when something hangs
const AGENT_TURN_MS = AGENT_APP_WAIT_MS + 60_000;

// How long each kind may hold the queue before the next in line goes on
export const QUEUE_LIMIT_MS: Record<QueuedWork, number> = {
  chat: AGENT_TURN_MS,
  "confirmed step": AGENT_TURN_MS,
  "answered questions": AGENT_TURN_MS,
  // Some edits run a step through the agent (closing sells everything), so they get as long as an answer
  edit: AGENT_TURN_MS,
  design: AGENT_TURN_MS,
  // Research, its backtest and its report have their own deadline, after which the run is marked as failed
  research: RESEARCH_DEADLINE_MS,
};
