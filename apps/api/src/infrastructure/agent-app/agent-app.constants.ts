// The header the person's Sandworm token travels in, never the body, so it is not in anything that logs a body. The agent runs
// the model through Sandworm as the person, on their own workspace's key.
export const SANDWORM_TOKEN_HEADER = "X-Sandworm-Token";

// The person's own key for the model, when they have one. It spends their credit, so it travels as their login does.
export const MODEL_KEY_HEADER = "X-Model-Key";

export const buildModelKeyHeader = (
  modelKey?: string
): Record<string, string> => (modelKey ? { [MODEL_KEY_HEADER]: modelKey } : {});

// What the agent answers with when the person's AI credit is used up
export const OUT_OF_CREDIT_STATUS = 402;
