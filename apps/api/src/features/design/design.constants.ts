import type { Fallback } from "./types/design-step.types";

// What a step of a design may hold. The agent's own tools hold it to less; these are the most this app will keep from any agent.
export const MAX_NAME_LENGTH = 60;
export const MAX_TERM_LENGTH = 40;
export const MAX_TERMS = 8;
export const MAX_NOTE_LENGTH = 400;
export const MAX_URL_LENGTH = 500;
// The most stocks the AI may choose for one strategy; a ticker is at most this long
export const MAX_CHOSEN_STOCKS = 12;
export const MAX_SYMBOL_LENGTH = 12;
// One piece of what the AI says as it works. Pieces are a few words each; a longer one is not from the model.
export const MAX_TEXT_PIECE = 2_000;

// The model a design runs on when the person hasn't chosen one: OpenRouter's own pick
export const DEFAULT_DESIGN_MODEL = "openrouter/auto";

// How long a finished design is kept to replay, for a page that opens just as it ends
export const FINISHED_RUN_KEPT_MS = 60_000;

// What the person is told when their AI couldn't design it, and the rules were read from the idea instead; with what puts it right, if they can
export const FALLBACK_REASON = {
  notSetUp: {
    reason: "Your AI isn't connected, so I read the rules from your idea.",
  },
  signedOut: {
    reason:
      "Your AI runs through Sandworm, which needs reconnecting, so I read the rules from your idea.",
    fix: "connect-sandworm",
  },
  failed: {
    reason: "Your AI couldn't finish, so I read the rest from your idea.",
  },
  stopped: {
    reason: "You stopped your AI, so I read the rest from your idea.",
  },
} as const satisfies Record<string, Fallback>;
