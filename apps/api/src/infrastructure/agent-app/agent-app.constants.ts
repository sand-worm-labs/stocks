// How long the chat waits for the agent to answer one message. Longer than the agent's own limit on a message
// (AGENT_MAX_SECONDS, 270), so it is the agent that says it ran out of time, and not this.
export const AGENT_APP_WAIT_MS = 290_000;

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
