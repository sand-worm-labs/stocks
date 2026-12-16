// What the person is told about connecting Sandworm, which their AI runs through. The outcomes are the API's `?sandworm=` values
// (apps/api features/auth/sandworm/sandworm-connect.ts).

export const RECONNECT_LABEL = "Reconnect Sandworm";
export const TRY_AGAIN_LABEL = "Try again";

export const CONNECT_NOTICE = {
  connected: {
    title: "Sandworm is connected",
    description: "Your AI can work again.",
  },
  declined: {
    title: "Sandworm isn't connected",
    description:
      "Your AI runs through Sandworm, so it can't work until you allow it.",
  },
  "other-account": {
    title: "That's a different Sandworm account",
    description:
      "Sandworm was signed in to another account than your wallet's. On Sandworm's page, choose “Not you?”, sign in with this wallet, then allow.",
  },
  failed: {
    title: "Sandworm couldn't be connected",
    description: "Nothing was changed. Try again in a moment.",
  },
} as const;

export type ConnectOutcome = keyof typeof CONNECT_NOTICE;

// Said instead of sending them to Sandworm again, when connecting has just failed
export const NEEDS_CONNECT_NOTICE = {
  title: "Your AI needs Sandworm",
  description: "Reconnect Sandworm so your AI can work.",
} as const;
