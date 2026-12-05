// The numbers the agent's chat runs on. Each is here so it can be found and changed without reading the code around it.

// The longest message a person can send, and the longest one the app keeps from an outside agent (a model's reply is long)
export const MESSAGE_MAX_LENGTH = 1000;
export const REQUEST_MAX_LENGTH = 4000;
export const REPLY_MAX_LENGTH = 20_000;
export const STEP_TEXT_MAX_LENGTH = 600;
export const TOOL_NAME_MAX_LENGTH = 100;
export const CLIENT_NAME_MAX_LENGTH = 100;
export const MODEL_NAME_MAX_LENGTH = 200;

// A step the agent proposed is not carried out on a confirm that comes much later: prices have moved since it was worked out
export const PROPOSAL_LIFETIME_MS = 30 * 60 * 1000;

// What is read back when the conversation is opened; a conversation is long-lived, and the page needs only its latest part
export const MOST_MESSAGES = 200;

// What the model is given of the conversation so far: the latest messages read back, of which this many words-only
// turns of at most this many characters each go to it. The steps and cards between are left out, since the model looks
// at the strategy again with its own tools.
export const HISTORY_ROWS_READ = 40;
export const HISTORY_TURNS = 12;
export const HISTORY_TURN_CHARS = 4000;

// By this many messages from the person, the chat has them ready to deploy their strategy, unless they said no
export const MESSAGES_TO_DEPLOY = 6;

// The most replies offered under one answer, and the longest one may be, whatever the agent app sends
export const MOST_SUGGESTIONS = 4;
export const SUGGESTION_MAX_LENGTH = 120;
