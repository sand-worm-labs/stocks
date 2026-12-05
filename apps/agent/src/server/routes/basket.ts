import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

import type { Config } from "../../config";
import {
  MAX_BASKET_STOCKS,
  MAX_MESSAGE_CHARS,
  MESSAGES,
  MODEL_PATTERN,
  MODEL_PATTERN_HINT,
} from "../../constants";
import { NotSignedIn, whoOwns } from "../../lib/identity";
import { describeError, logger } from "../../lib/log";
import { draftBasket } from "../../mastra/agents/basket-agent";
import { credentialsOf, readJson, send, stopWhenGone } from "../request";

const log = logger("basket-route");

export const basketSchema = z.object({
  request: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  model: z.string().trim().regex(MODEL_PATTERN, MODEL_PATTERN_HINT),
  current: z.array(z.string().max(16)).max(MAX_BASKET_STOCKS).default([]),
});

/// Chooses a basket's stocks from the person's words
export async function handleBasket(
  request: IncomingMessage,
  response: ServerResponse,
  config: Config
) {
  const requestId = randomUUID().slice(0, 8);
  const credentials = credentialsOf(request, response, requestId);
  if (!credentials) return;

  const body = await readJson(request).catch(() => undefined);
  const parsed = basketSchema.safeParse(body);
  if (!parsed.success) {
    return send(response, 400, { error: MESSAGES.badBasketRequest });
  }

  const { signal, done } = stopWhenGone(response, config);
  try {
    // Asked before the model is, so nothing is paid for with a token that has run out
    const ownerId = await whoOwns(config.apiUrl, credentials.token);
    const run = {
      requestId,
      ownerId,
      token: credentials.token,
      sandwormToken: credentials.sandwormToken,
      modelKey: credentials.modelKey,
      ...parsed.data,
    };
    const basket = await draftBasket(config, run, signal);
    send(response, 200, basket);
  } catch (error) {
    if (error instanceof NotSignedIn) {
      return send(response, 401, { error: MESSAGES.signInAgain });
    }
    if (signal.aborted) {
      return send(response, 504, { error: MESSAGES.tookTooLong });
    }
    log.error("The basket could not be chosen", {
      requestId,
      ...describeError(error),
    });
    send(response, 500, { error: MESSAGES.wentWrong });
  } finally {
    done();
  }
}
