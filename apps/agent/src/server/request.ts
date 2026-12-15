import type { IncomingMessage, ServerResponse } from "node:http";

import {
  MAX_BODY_BYTES,
  MESSAGES,
  MODEL_KEY_HEADER,
  SANDWORM_TOKEN_HEADER,
} from "../constants";
import { logger } from "../lib/log";

const log = logger("http");

// What every route needs from a request, and how it answers: the helpers each route is built from

export function send(response: ServerResponse, status: number, body: unknown) {
  response
    .writeHead(status, { "Content-Type": "application/json" })
    .end(JSON.stringify(body));
}

export async function readJson(request: IncomingMessage): Promise<unknown> {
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

/// The person's own key for the model, when the API sent one
export function modelKeyOf(request: IncomingMessage) {
  const given = request.headers[MODEL_KEY_HEADER];
  if (typeof given !== "string") return undefined;
  return given.trim() || undefined;
}

/// Both logins a request must carry, or the refusal already sent. The token is
/// whose work it is; the Sandworm login is what the model is run through.
export function credentialsOf(
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string
) {
  const token = bearerOf(request);
  if (!token) {
    log.info("Refused: no token", { requestId });
    send(response, 401, { error: MESSAGES.signIn });
    return undefined;
  }

  const sandwormToken = sandwormTokenOf(request);
  if (!sandwormToken) {
    log.info("Refused: not signed in to Sandworm", { requestId });
    send(response, 401, { error: MESSAGES.signedOutOfSandworm });
    return undefined;
  }
  const modelKey = modelKeyOf(request);
  return { token, sandwormToken, modelKey };
}

// What is answered to a caller that went away, as nginx says it: no one reads it, but it is not a failure of ours
export const CLIENT_GONE = 499;

/// Stops the work when the caller goes away, which is how the person stops it. There is no time limit: a run is bounded by its
/// tokens.
export function stopWhenGone(response: ServerResponse) {
  const stop = new AbortController();
  response.on("close", () => stop.abort());
  return stop.signal;
}
