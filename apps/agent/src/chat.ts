import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

import { gateDestructive, type Proposal } from "./approvals";
import type { Config } from "./config";
import { instructionsFor } from "./instructions";
import { logger } from "./log";
import { modelFor, providerOptionsFor, type ModelChoice } from "./model";
import { connectTools } from "./tools";

const log = logger("chat");

export type Turn = { role: "user" | "assistant"; content: string };

// Everything one message belongs to: who it is for and their token to act as them, which strategy's chat it is in, the model they
// chose, and the conversation so far
export type Run = ModelChoice & {
  requestId: string;
  token: string;
  strategyId: string;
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

/// Kept with the run, so a tool, a trace or a later memory knows whose work it is and which chat it is in
export function contextOf({ ownerId, strategyId }: Run) {
  const context = new RequestContext();
  context.set("ownerId", ownerId);
  context.set("strategyId", strategyId);
  return context;
}

export type Answer = { text: string; proposals: Proposal[] };

/// One message from the person, answered. It acts through the Stocks MCP as them, with tools made for their token and closed
/// afterwards; a step that moves money or removes something is not taken but returned, for the person to confirm. What it does on
/// the way is told to the strategy's chat by the MCP server itself.
export async function answer(
  config: Config,
  run: Run,
  signal: AbortSignal
): Promise<Answer> {
  const { requestId, strategyId, model } = run;
  const startedAt = Date.now();
  log.info("Answering", {
    requestId,
    strategyId,
    model,
    earlierTurns: run.earlier.length,
  });

  const connected = await connectTools(config.mcpUrl, run.token, requestId);
  try {
    const proposals: Proposal[] = [];
    const agent = new Agent({
      id: "stocks-agent",
      name: "Stocks agent",
      instructions: instructionsFor(strategyId),
      model: modelFor(config, run),
      tools: gateDestructive(connected.tools, strategyId, proposals),
    });
    const result = await agent.generate(messagesOf(run), {
      maxSteps: config.maxSteps,
      abortSignal: signal,
      requestContext: contextOf(run),
      providerOptions: providerOptionsFor(run),
    });

    log.info("Answered", {
      requestId,
      ms: Date.now() - startedAt,
      steps: result.steps?.length,
      totalTokens: result.usage?.totalTokens,
      finishReason: result.finishReason,
      proposals: proposals.length,
    });
    return { text: result.text, proposals };
  } finally {
    await connected.close();
  }
}
