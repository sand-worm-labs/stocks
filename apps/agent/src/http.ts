import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

import { answer } from "./chat";
import type { Config } from "./config";
import {
  MAX_BODY_BYTES,
  MAX_EARLIER_TURNS,
  MAX_MESSAGE_CHARS,
  MAX_STRATEGY_ID_CHARS,
  MAX_TOOL_NAME_CHARS,
  MAX_TURN_CHARS,
  MESSAGES,
  MODEL_PATTERN,
  MODEL_PATTERN_HINT,
  SANDWORM_TOKEN_HEADER,
  STRATEGY_ID_HINT,
  STRATEGY_ID_PATTERN,
  TOOL_NAME_PATTERN,
} from "./constants";
import { NotSignedIn, whoOwns } from "./identity";
import { describeError, logger } from "./log";
import { runConfirmedTool, ToolRefused } from "./tools";

const log = logger("http");

// What the chat sends with every message: the message, the strategy whose chat
// it is in, the model the person chose and the conversation so far
export const chatSchema = z.object({
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  strategyId: z
    .string()
    .trim()
    .min(1)
    .max(MAX_STRATEGY_ID_CHARS)
    .regex(STRATEGY_ID_PATTERN, STRATEGY_ID_HINT),
  model: z.string().trim().regex(MODEL_PATTERN, MODEL_PATTERN_HINT),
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

function send(response: ServerResponse, status: number, body: unknown) {
  response
    .writeHead(status, { "Content-Type": "application/json" })
    .end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new Error("Too large");
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export const bearerOf = (request: IncomingMessage) =>
  request.headers.authorization?.replace(/^Bearer /i, "");

/// The person's login on Sandworm, which the model is run through. It travels
/// in a header and never the body.
export function sandwormTokenOf(request: IncomingMessage) {
  const given = request.headers[SANDWORM_TOKEN_HEADER];
  return typeof given === "string" ? given.trim() : "";
}

// Stops the work when the person goes away or when it goes on too long, and
// says which of the two it was
function stopWhenGone(response: ServerResponse, config: Config) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), config.maxSeconds * 1000);
  response.on("close", () => stop.abort());
  return { signal: stop.signal, done: () => clearTimeout(timer) };
}

// One message: checked, then answered as the person it is from
async function handleChat(
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) {
  const requestId = randomUUID().slice(0, 8);
  const token = bearerOf(request);
  if (!token) {
    log.info("Refused: no token", { requestId });
    return send(response, 401, { error: MESSAGES.signIn });
  }

  const sandwormToken = sandwormTokenOf(request);
  if (!sandwormToken) {
    log.info("Refused: not signed in to Sandworm", { requestId });
    return send(response, 401, { error: MESSAGES.signedOutOfSandworm });
  }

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
    const ownerId = await whoOwns(config.apiUrl, token);
    const run = { requestId, token, ownerId, sandwormToken, ...parsed.data };
    const { text, proposals } = await answer(config, run, signal);
    send(response, 200, { text, proposals });
  } catch (error) {
    if (error instanceof NotSignedIn) {
      return send(response, 401, { error: MESSAGES.signInAgain });
    }
    if (signal.aborted) {
      log.warn("Stopped: the person left or it took too long", { requestId });
      return send(response, 504, { error: MESSAGES.tookTooLong });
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

// A step the person confirmed: which tool, and what it was asked to do
export const toolSchema = z.object({
  tool: z.string().max(MAX_TOOL_NAME_CHARS).regex(TOOL_NAME_PATTERN),
  args: z.record(z.string(), z.unknown()),
});

// Runs one step the person confirmed, as them. The tool is checked to be one
// that waits for a confirmation, so this can't be used to skip the model's
// reading for anything else.
async function handleTool(
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) {
  const requestId = randomUUID().slice(0, 8);
  const token = bearerOf(request);
  if (!token) return send(response, 401, { error: MESSAGES.signIn });

  const parsed = toolSchema.safeParse(
    await readJson(request).catch(() => undefined)
  );
  if (!parsed.success) {
    return send(response, 400, { error: MESSAGES.badToolRequest });
  }

  const { tool, args } = parsed.data;
  try {
    const text = await runConfirmedTool(
      config.mcpUrl,
      token,
      requestId,
      tool,
      args
    );
    send(response, 200, { text });
  } catch (error) {
    if (error instanceof NotSignedIn) {
      return send(response, 401, { error: MESSAGES.signInAgain });
    }
    if (error instanceof ToolRefused) {
      return send(response, 400, { error: error.message });
    }
    // What the tool refused with is for the person to read: it says why
    const message = error instanceof Error ? error.message : String(error);
    log.warn("A confirmed step was refused", {
      requestId,
      tool,
      error: message,
    });
    send(response, 422, { error: message });
  }
}

export function createHandler(config: Config) {
  return (request: IncomingMessage, response: ServerResponse) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (pathname === "/health") return send(response, 200, { ok: true });
    const handle =
      pathname === "/chat"
        ? handleChat
        : pathname === "/tool"
          ? handleTool
          : undefined;
    if (!handle) return send(response, 404, { error: MESSAGES.notFound });
    if (request.method !== "POST") {
      return send(response, 405, { error: MESSAGES.usePost });
    }

    handle(request, response, config).catch(error => {
      log.error("Unhandled", describeError(error));
      if (!response.headersSent) {
        send(response, 500, { error: MESSAGES.wentWrong });
      }
    });
  };
}
