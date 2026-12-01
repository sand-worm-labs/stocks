// How long the chat waits for the agent to answer one message. Longer than the agent's own limit on a message
// (AGENT_MAX_SECONDS, 180), so it is the agent that says it ran out of time, and not this.
export const AGENT_APP_WAIT_MS = 200_000;

// The header the person's Sandworm token travels in, never the body, so it is not in anything that logs a body. The agent runs
// the model through Sandworm as the person, on their own workspace's key.
export const SANDWORM_TOKEN_HEADER = 'X-Sandworm-Token';
