import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

import type { Config } from "../../config";
import {
  MAX_MESSAGE_CHARS,
  MESSAGES,
  MODEL_PATTERN,
  MODEL_PATTERN_HINT,
} from "../../constants";
import type { DesignEvent } from "../../mastra/tools/design-events";
import { runDesign } from "../../mastra/agents/design-agent";
import { NotSignedIn, whoOwns } from "../../lib/identity";
import { describeError, logger } from "../../lib/log";
import { credentialsOf, readJson, send, stopWhenGone } from "../request";

const log = logger("design-route");

export const designSchema = z.object({
  idea: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  model: z.string().trim().regex(MODEL_PATTERN, MODEL_PATTERN_HINT),
});

// One step a line, written as it happens. A line is flushed at once, so the person sees each step when it is taken, not at the end.
function streamTo(response: ServerResponse) {
  response.writeHead(200, {
    "Content-Type": "application/x-ndjson",
    "Cache-Control": "no-cache",
  });
  return (event: DesignEvent) => {
    if (!response.writableEnded) response.write(`${JSON.stringify(event)}\n`);
  };
}

/// Designs a strategy from an idea, streaming each step as it is taken. What
/// goes wrong before the stream starts is a status, as for any route; after,
/// it is the stream's last line, as the status has been sent.
export async function handleDesign(
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) {
  const requestId = randomUUID().slice(0, 8);
  const credentials = credentialsOf(request, response, requestId);
  if (!credentials) return;

  const parsed = designSchema.safeParse(
    await readJson(request).catch(() => undefined)
  );
  if (!parsed.success) {
    return send(response, 400, { error: MESSAGES.badDesignRequest });
  }

  let ownerId: string;
  try {
    ownerId = await whoOwns(config.apiUrl, credentials.token);
  } catch (error) {
    if (error instanceof NotSignedIn) {
      return send(response, 401, { error: MESSAGES.signInAgain });
    }
    throw error;
  }

  const emit = streamTo(response);
  const { signal, done } = stopWhenGone(response, config);
  const run = {
    requestId,
    ownerId,
    token: credentials.token,
    sandwormToken: credentials.sandwormToken,
    modelKey: credentials.modelKey,
    ...parsed.data,
  };
  try {
    await runDesign(config, run, emit, signal);
  } catch (error) {
    const message = signal.aborted ? MESSAGES.tookTooLong : MESSAGES.wentWrong;
    log.warn("The design stopped", { requestId, ...describeError(error) });
    emit({ type: "error", message });
  } finally {
    done();
    response.end();
  }
}
