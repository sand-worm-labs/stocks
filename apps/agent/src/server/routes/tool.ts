import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

import type { Config } from "../../config";
import {
  MAX_TOOL_NAME_CHARS,
  MESSAGES,
  TOOL_NAME_PATTERN,
} from "../../constants";
import { NotSignedIn } from "../../lib/identity";
import { logger } from "../../lib/log";
import { bearerOf, readJson, send } from "../request";
import {
  runConfirmedTool,
  ToolRefused,
  ToolsUnavailable,
} from "../../mastra/mcp/stocks-mcp";

const log = logger("tool-route");

// A step the person confirmed: which tool, and what it was asked to do
export const toolSchema = z.object({
  tool: z.string().max(MAX_TOOL_NAME_CHARS).regex(TOOL_NAME_PATTERN),
  args: z.record(z.string(), z.unknown()),
});

// What to answer when the step didn't run
function sendStepError(
  response: ServerResponse,
  error: unknown,
  step: { requestId: string; tool: string }
) {
  if (error instanceof NotSignedIn) {
    return send(response, 401, { error: MESSAGES.signInAgain });
  }
  if (error instanceof ToolRefused) {
    return send(response, 400, { error: error.message });
  }
  if (error instanceof ToolsUnavailable) {
    return send(response, 503, { error: MESSAGES.toolsUnavailable });
  }
  // What the tool refused with is for the person to read: it says why
  const message = error instanceof Error ? error.message : String(error);
  log.warn("A confirmed step was refused", { ...step, error: message });
  send(response, 422, { error: message });
}

/// Runs one step the person confirmed, as them. The tool is checked to be one that waits for a confirmation, so this can't be
/// used to skip the model's reading for anything else.
export async function handleTool(
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) {
  const requestId = randomUUID().slice(0, 8);
  const token = bearerOf(request);
  if (!token) return send(response, 401, { error: MESSAGES.signIn });

  const body = await readJson(request).catch(() => undefined);
  const parsed = toolSchema.safeParse(body);
  if (!parsed.success) {
    return send(response, 400, { error: MESSAGES.badToolRequest });
  }

  const { tool, args } = parsed.data;
  const caller = { mcpUrl: config.mcpUrl, token, requestId };
  try {
    const text = await runConfirmedTool(caller, { name: tool, args });
    send(response, 200, { text });
  } catch (error) {
    sendStepError(response, error, { requestId, tool });
  }
}
