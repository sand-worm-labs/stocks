import { MCPClient } from "@mastra/mcp";

import { NotSignedIn } from "../../lib/identity";
import {
  MCP_SERVER_NAME,
  MESSAGES,
  OUTSIDE_ONLY_TOOLS,
  SANDWORM_ASKS_FIRST,
  SANDWORM_PREFIX,
  STOCKS_ASKS_FIRST,
  TOOL_PREFIX,
} from "../../constants";
import { describeError, logger } from "../../lib/log";
import { readToolAnswer } from "./tool-answer";

const log = logger("tools");

type Annotated = {
  mcp?: { annotations?: { destructiveHint?: boolean; readOnlyHint?: boolean } };
};

// A tool that moves money or removes something that can't be put back. The
// model can ask for one, but it is the person who confirms it (approvals.ts),
// and the server checks every one too, with an approval its preview gives.
export const isDestructive = (tool: Annotated) =>
  tool.mcp?.annotations?.destructiveHint === true;

/** Whether a tool is one of Sandworm's that waits for the person */
export function isSandwormRisk(toolKey: string) {
  const name = toolKey.slice(TOOL_PREFIX.length);
  const plain = name.startsWith(SANDWORM_PREFIX)
    ? name.slice(SANDWORM_PREFIX.length)
    : name;
  return SANDWORM_ASKS_FIRST.has(plain);
}

const isStocksAskFirst = (toolKey: string) =>
  STOCKS_ASKS_FIRST.has(toolKey.slice(TOOL_PREFIX.length));

export const waitsForConfirm = (toolKey: string, tool: Annotated) =>
  isDestructive(tool) || isSandwormRisk(toolKey) || isStocksAskFirst(toolKey);

const isRefused = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return /\b401\b|unauthori[sz]ed/i.test(message);
};

// The Stocks tools could not be listed, so there is nothing to act or look
// things up with
export class ToolsUnavailable extends Error {}

type Listed<Tool> = {
  tools: Record<string, Tool>;
  errors: Record<string, string>;
};

/// The tools out of what the client listed. A server that failed is only noted
/// beside an empty list, and a model with no tools answers from nothing, so
/// both are refused here.
export function toolsFrom<Tool>({ tools, errors }: Listed<Tool>) {
  const failure = errors[MCP_SERVER_NAME];
  if (failure) throw new ToolsUnavailable(failure);
  if (Object.keys(tools).length === 0) {
    throw new ToolsUnavailable("The server listed no tools");
  }
  return tools;
}

/// The tools of the Stocks MCP, as the person whose token this is. One
/// connection per message: the token is theirs alone, so nothing is shared
/// between people, and the connection is closed when the message is answered.
export async function connectTools(
  mcpUrl: string,
  token: string,
  requestId: string
) {
  const client = new MCPClient({
    id: `stocks-${requestId}`,
    servers: {
      [MCP_SERVER_NAME]: {
        url: new URL(mcpUrl),
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      },
    },
    registerProcessHooks: false,
  });

  try {
    const listed = await client.listToolsWithErrors();
    const tools = toolsFrom(listed);
    const names = Object.keys(tools);
    const gated = Object.entries(tools).filter(([key, tool]) =>
      waitsForConfirm(key, tool)
    );
    log.info("Connected to the Stocks MCP", {
      requestId,
      tools: names.length,
      waitForConfirm: gated.length,
    });
    return { tools, close: () => client.disconnect() };
  } catch (error) {
    await client.disconnect().catch(() => undefined);
    if (isRefused(error)) {
      log.warn("The Stocks MCP refused the token", { requestId });
      throw new NotSignedIn();
    }
    log.error("The Stocks tools could not be listed", {
      requestId,
      ...describeError(error),
    });
    throw error;
  }
}

/// The tools the app's own chat agent is given: all but those that are only for an outside agent
export function chatTools<Tool>(tools: Record<string, Tool>) {
  const outsideOnly = new Set(
    OUTSIDE_ONLY_TOOLS.map(name => `${TOOL_PREFIX}${name}`)
  );
  const kept = Object.entries(tools).filter(([key]) => !outsideOnly.has(key));
  return Object.fromEntries(kept);
}

type Runnable = {
  execute?: (input: never, context: never) => Promise<unknown>;
};

/// Runs one tool that waits for a confirmation, as the person who confirmed
/// it. Only those: anything else goes through the model, which is the one
/// that reads and explains. Says what the tool answered.
export async function runConfirmedTool(
  mcpUrl: string,
  token: string,
  requestId: string,
  name: string,
  args: Record<string, unknown>
) {
  const connected = await connectTools(mcpUrl, token, requestId);
  try {
    const key = `${TOOL_PREFIX}${name}`;
    const tool = connected.tools[key] as
      (Runnable & Parameters<typeof isDestructive>[0]) | undefined;
    if (!tool?.execute) throw new ToolRefused(MESSAGES.notAvailable);
    if (!waitsForConfirm(key, tool))
      throw new ToolRefused(MESSAGES.notConfirmable);

    log.info("Running a confirmed step", { requestId, tool: name });
    const answer = await tool.execute(args as never, {} as never);
    const { text, isError } = readToolAnswer(answer);
    // So a step the tool refused is never reported to the person as done
    if (isError) throw new Error(text);
    return text;
  } finally {
    await connected.close();
  }
}

// The tool is not one this can run
export class ToolRefused extends Error {}
