import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

import type { Config } from "./config";
import { INSTRUCTIONS } from "./instructions";
import { logger } from "./log";
import { modelFor, providerOptionsFor, type ModelChoice } from "./model";

const log = logger("chat");

export type Turn = { role: "user" | "assistant"; content: string };

// Everything one message belongs to: who it is for, the model they chose, and
// the conversation so far
export type Run = ModelChoice & {
  requestId: string;
  message: string;
  earlier: Turn[];
};

// One member for each role, so the role stays a plain word and not a union
// the framework can't take
const asMessage = (turn: Turn) =>
  turn.role === "user"
    ? ({ role: "user", content: turn.content } as const)
    : ({ role: "assistant", content: turn.content } as const);

/// The conversation as the framework takes it: what was said before, then the
/// message to answer
export const messagesOf = ({ earlier, message }: Run) => [
  ...earlier.map(asMessage),
  { role: "user" as const, content: message },
];

/// Kept with the run, so a trace or a later memory knows whose chat it is
export function contextOf({ ownerId }: Run) {
  const context = new RequestContext();
  context.set("ownerId", ownerId);
  return context;
}

export type Answer = { text: string };

/// One message from the person, answered in words. Chat only for now: the
/// agent has no tools, so it talks and does nothing else.
export async function answer(
  config: Config,
  run: Run,
  signal: AbortSignal
): Promise<Answer> {
  const { requestId, model } = run;
  const startedAt = Date.now();
  log.info("Answering", { requestId, model, earlierTurns: run.earlier.length });

  const agent = new Agent({
    id: "stocks-agent",
    name: "Stocks agent",
    instructions: INSTRUCTIONS,
    model: modelFor(config, run),
  });
  const result = await agent.generate(messagesOf(run), {
    abortSignal: signal,
    requestContext: contextOf(run),
    providerOptions: providerOptionsFor(run),
  });

  log.info("Answered", {
    requestId,
    ms: Date.now() - startedAt,
    totalTokens: result.usage?.totalTokens,
    finishReason: result.finishReason,
  });
  return { text: result.text };
}
