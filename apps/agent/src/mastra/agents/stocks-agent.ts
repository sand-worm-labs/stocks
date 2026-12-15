import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

import type { Proposal } from "../tools/approvals";
import { createTokenBudget, type TokenBudget } from "../token-budget";
import { buildTools } from "./chat-tools";
import { getFinalAnswer } from "./final-answer";
import { delegationFor } from "./research-team";
import type { Config } from "../../config";
import { instructionsFor } from "../instructions/chat";
import { logger } from "../../lib/log";
import { modelFor, providerOptionsFor, type ModelChoice } from "../model";
import { connectTools } from "../mcp/stocks-mcp";
import { connectSearch } from "../tools/web-search";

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
  standing?: string;
};

// One member for each role, so the role stays a plain word and not a union
// the framework can't take
const asMessage = (turn: Turn) =>
  turn.role === "user"
    ? ({ role: "user", content: turn.content } as const)
    : ({ role: "assistant", content: turn.content } as const);

/// The conversation as the framework takes it: what was said before, then the
/// message to answer
export const buildMessages = ({ earlier, message }: Run) => [
  ...earlier.map(asMessage),
  { role: "user" as const, content: message },
];

/// Kept with the run, so a tool, a trace or a later memory knows whose work it is and which chat it is in
export function buildRequestContext({ ownerId, strategyId }: Run) {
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

type Built = ReturnType<typeof buildTools>;

// The lead: it works on the strategy itself and hands research to its sub-agents, all spending from one budget
function createStocksAgent(
  config: Config,
  run: Run,
  { tools, team, canSearch, canBrowse }: Built,
  budget: TokenBudget
) {
  const { strategyId, notebookUrl, standing } = run;
  return new Agent({
    id: "stocks-agent",
    name: "Stocks agent",
    description:
      "Works on one person's strategies and researches questions, with sources.",
    defaultOptions: { ...budget.limits, delegation: delegationFor(budget) },
    instructions: instructionsFor(
      strategyId,
      canSearch,
      canBrowse,
      notebookUrl,
      standing
    ),
    model: modelFor(config, run),
    tools,
    agents: team,
  });
}

// The model's work on one message, with the tools made for it
async function generateAnswer(
  config: Config,
  run: Run,
  {
    signal,
    built,
    budget,
  }: { signal: AbortSignal; built: Built; budget: TokenBudget }
) {
  const startedAt = Date.now();
  const agent = createStocksAgent(config, run, built, budget);
  const result = await agent.generate(buildMessages(run), {
    abortSignal: signal,
    requestContext: buildRequestContext(run),
    providerOptions: providerOptionsFor(run),
  });

  // A stopped run comes back as an empty answer, not an error, and would be sent as if it were one
  signal.throwIfAborted();

  log.info("Answered", {
    requestId: run.requestId,
    ms: Date.now() - startedAt,
    steps: result.steps.length,
    // With the sub-agents' tokens, which the lead's usage leaves out
    totalTokens: budget.spent(),
    finishReason: result.finishReason,
    proposals: built.proposals.length,
    suggestions: built.suggestions.length,
  });
  return getFinalAnswer(result.steps);
}

/// One message from the person, answered. It acts through the Stocks MCP as them, with tools made for their token and closed
/// afterwards; a step that moves money or removes something is not taken but returned, for the person to confirm. What it does on
/// the way is told to the strategy's chat by the MCP server itself.
export async function answer(
  config: Config,
  run: Run,
  signal: AbortSignal
): Promise<Answer> {
  const { requestId, strategyId, model } = run;
  log.info("Answering", {
    requestId,
    strategyId,
    model,
    earlierTurns: run.earlier.length,
  });

  const connected = await connectTools(config.mcpUrl, run.token, requestId);
  const web = await connectSearch(config, requestId);
  try {
    const budget = createTokenBudget(config.maxTokens);
    const built = buildTools({
      config,
      run,
      signal,
      stocks: connected.tools,
      web: web.tools,
      budget,
    });
    const text = await generateAnswer(config, run, { signal, built, budget });
    const { proposals, suggestions } = built;
    return { text, proposals, suggestions };
  } finally {
    await web.close();
    await connected.close();
  }
}
