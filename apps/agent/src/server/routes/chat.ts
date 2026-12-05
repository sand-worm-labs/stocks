import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

import { answer } from "../../mastra/agents/stocks-agent";
import type { Config } from "../../config";
import {
  MAX_EARLIER_TURNS,
  MAX_MESSAGE_CHARS,
  MAX_STRATEGY_ID_CHARS,
  MAX_TURN_CHARS,
  MESSAGES,
  MODEL_PATTERN,
  MODEL_PATTERN_HINT,
  STRATEGY_ID_HINT,
  STRATEGY_ID_PATTERN,
} from "../../constants";
import { NotSignedIn, whoOwns } from "../../lib/identity";
import { describeError, logger } from "../../lib/log";
import { isOutOfCredit, isPersonsCredit } from "../../lib/out-of-credit";
import { credentialsOf, readJson, send, stopWhenGone } from "../request";
import { ToolsUnavailable } from "../../mastra/mcp/stocks-mcp";

const log = logger("chat-route");

// What the chat sends with every message: the message, the strategy whose chat it is in, the model the person chose and the
// conversation so far
export const chatSchema = z.object({
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  strategyId: z
    .string()
    .trim()
    .min(1)
    .max(MAX_STRATEGY_ID_CHARS)
    .regex(STRATEGY_ID_PATTERN, STRATEGY_ID_HINT),
  model: z.string().trim().regex(MODEL_PATTERN, MODEL_PATTERN_HINT),
  // The strategy's research notebook, when it has one
  notebookUrl: z.url().max(500).optional(),
  // The strategy as it stands, in words, so the model never has to guess whether its rules are confirmed
  standing: z.string().max(4000).optional(),
  earlier: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(MAX_TURN_CHARS),
      })
    )
    .max(MAX_EARLIER_TURNS)
    .default([]),
});

/// One message: checked, then answered as the person it is from
export async function handleChat(
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) {
  const requestId = randomUUID().slice(0, 8);
  const credentials = credentialsOf(request, response, requestId);
  if (!credentials) return;

  const body = await readJson(request).catch(() => undefined);
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    const problem = parsed.error.issues[0];
    log.info("Refused: bad request", {
      requestId,
      field: problem?.path.join("."),
    });
    return send(response, 400, {
      error: problem?.message ?? MESSAGES.badRequest,
    });
  }

  const { signal, done } = stopWhenGone(response, config);
  try {
    const ownerId = await whoOwns(config.apiUrl, credentials.token);
    const run = {
      requestId,
      ownerId,
      token: credentials.token,
      sandwormToken: credentials.sandwormToken,
      modelKey: credentials.modelKey,
      ...parsed.data,
    };
    const reply = await answer(config, run, signal);
    send(response, 200, reply);
  } catch (error) {
    if (error instanceof NotSignedIn) {
      return send(response, 401, { error: MESSAGES.signInAgain });
    }
    if (signal.aborted) {
      log.warn("Stopped: the person left or it took too long", { requestId });
      return send(response, 504, { error: MESSAGES.tookTooLong });
    }
    // Already logged with its reason where the tools were listed
    if (error instanceof ToolsUnavailable) {
      return send(response, 503, { error: MESSAGES.toolsUnavailable });
    }
    // Said apart from other failures, so the app can tell the person
    const { modelKey } = credentials;
    if (isOutOfCredit(error) && isPersonsCredit(config, modelKey)) {
      log.warn("Out of AI credit", { requestId });
      return send(response, 402, { error: MESSAGES.outOfCredit });
    }
    log.error("The message could not be answered", {
      requestId,
      ...describeError(error),
    });
    throw error;
  } finally {
    done();
  }
}
