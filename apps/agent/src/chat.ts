import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

import { gateDestructive, type Proposal } from "./approvals";
import type { Config } from "./config";
import { APP_TITLE, MODEL_PROXY_PATH, OPENROUTER_PROVIDER } from "./constants";
import { anonymousId } from "./identity";
import { instructionsFor } from "./instructions";
import { logger } from "./log";
import { connectTools } from "./tools";

const log = logger("chat");

export type Turn = { role: "user" | "assistant"; content: string };

// Everything one message belongs to: who it is for, which strategy's chat it
// is in, and the model and key they chose
export type Run = {
  requestId: string;
  token: string;
  ownerId: string;
  strategyId: string;
  model: string;
  // The person's login on Sandworm: the model is run through it, on their own workspace
  sandwormToken: string;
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

/// Kept with the run, so a tool, a trace or a later memory knows whose work it
/// is and which chat it is in
export function contextOf({ ownerId, strategyId }: Run) {
  const context = new RequestContext();
  context.set("ownerId", ownerId);
  context.set("strategyId", strategyId);
  return context;
}

type Tools = ConstructorParameters<typeof Agent>[0]["tools"];

// The agent for one message, on the model the person chose. The model is reached through Sandworm's proxy as the person, so their
// key, their spending limit and their workspace's settings stay Sandworm's.
function buildAgent(config: Config, run: Run, tools: Tools) {
  const model: `${string}/${string}` = `${OPENROUTER_PROVIDER}/${run.model}`;
  return new Agent({
    id: "stocks-agent",
    name: "Stocks agent",
    instructions: instructionsFor(run.strategyId),
    model: {
      id: model,
      apiKey: run.sandwormToken,
      url: config.modelUrl ?? `${config.sandwormApiUrl}${MODEL_PROXY_PATH}`,
      headers: { "X-Title": APP_TITLE },
    },
    tools,
  });
}

export type Answer = { text: string; proposals: Proposal[] };

/// One message from the person, answered. The tools are made for their token
/// and closed afterwards. Returns the closing text; what the agent did on the
/// way is told to the strategy's chat by the MCP server itself.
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
    // Every tool, but a step that moves money waits for the person
    const proposals: Proposal[] = [];
    const tools = gateDestructive(connected.tools, strategyId, proposals);
    const agent = buildAgent(config, run, tools);
    const result = await agent.generate(messagesOf(run), {
      maxSteps: config.maxSteps,
      abortSignal: signal,
      requestContext: contextOf(run),
      providerOptions: { openrouter: { user: anonymousId(run.ownerId) } },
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
