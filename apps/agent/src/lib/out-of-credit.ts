import { z } from "zod";

import type { Config } from "../config";

// What a model provider's refusal carries
const refusalSchema = z.object({ statusCode: z.number(), message: z.string() });

// OpenRouter answers 402 when there is no credit, and 403 in these words when a key has spent its limit
const PAYMENT_REQUIRED = 402;
const FORBIDDEN = 403;
const KEY_LIMIT = /key limit exceeded/i;

export function isOutOfCredit(error: unknown) {
  const parsed = refusalSchema.safeParse(error);
  if (!parsed.success) return false;

  const { statusCode, message } = parsed.data;
  if (statusCode === PAYMENT_REQUIRED) return true;
  return statusCode === FORBIDDEN && KEY_LIMIT.test(message);
}

/// Whether the credit the model runs on is the person's: their own key, or their Sandworm account. On this app's shared
/// key it is ours that ran out, and there is nothing to ask them to pay.
export const isPersonsCredit = (config: Config, modelKey?: string) =>
  Boolean(modelKey) || !config.openrouterApiKey;
