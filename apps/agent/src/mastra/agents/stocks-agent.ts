import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

import { gateDestructive, type Proposal } from "../tools/approvals";
import { browserTools } from "../tools/browser-tool";
import { reportFailures } from "../tools/tool-failures";
import { finalAnswer } from "./final-answer";
import type { Config } from "../../config";
import { instructionsFor } from "../instructions/chat";
import { logger } from "../../lib/log";
import { modelFor, providerOptionsFor, type ModelChoice } from "../model";
import { SUGGEST_TOOL, suggestionsTool } from "../tools/suggest-replies-tool";
import { chatTools, connectTools } from "../mcp/stocks-mcp";
import { connectWebSearch } from "../mcp/decodo-mcp";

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
  notebookUrl?: string;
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

export type Answer = {
  text: string;
  proposals: Proposal[];
  suggestions: string[];
};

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
  const web = await connectWebSearch(config.decodoApiKey, requestId);
  try {
    const proposals: Proposal[] = [];
    const suggestions: string[] = [];
    const tools = chatTools(connected.tools);
    const reported = reportFailures(tools, requestId);
    const gated = gateDestructive(reported, strategyId, proposals);
    const canSearch = Object.keys(web.tools).length > 0;
    const browser = browserTools(config.browser);
    const canBrowse = Object.keys(browser).length > 0;
    const agent = new Agent({
      id: "stocks-agent",
      name: "Stocks agent",
      description:
        "Works on one person's strategies and researches questions, with sources.",
      defaultOptions: { maxSteps: config.maxSteps },
      instructions: instructionsFor(
        strategyId,
        canSearch,
        canBrowse,
        run.notebookUrl
      ),
      model: modelFor(config, run),
      tools: {
        ...gated,
        ...web.tools,
        ...browser,
        [SUGGEST_TOOL]: suggestionsTool(suggestions),
      },
    });
    const result = await agent.generate(messagesOf(run), {
      abortSignal: signal,
      requestContext: contextOf(run),
      providerOptions: providerOptionsFor(run),
    });

    log.info("Answered", {
      requestId,
      ms: Date.now() - startedAt,
      steps: result.steps.length,
      totalTokens: result.usage.totalTokens,
      finishReason: result.finishReason,
      proposals: proposals.length,
      suggestions: suggestions.length,
    });
    const text = finalAnswer(result.steps);
    return { text, proposals, suggestions };
  } finally {
    await web.close();
    await connected.close();
  }
}
