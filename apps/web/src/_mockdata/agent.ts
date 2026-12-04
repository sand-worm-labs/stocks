export const agentMockData = {
  rules: {
    status: "Waiting for you",
  },
  research: {
    status: "Researching",
    intro:
      "Rules locked. Eight steps, each in its own notebook. The results fill in as they finish.",
  },
  report: {
    status: "Results ready",
    intro: "The verdict is in. Read it, then review and trade.",
  },
  cantMeet: {
    status: "Can't build this",
    intro:
      "I can't build this, for two separate reasons. I won't make up a strategy that only looks like it fits.",
    waysOut: [
      "4 stocks at 15%+, rest in cash",
      "4 stocks at 25% each",
      "Widen to AI and robotics",
    ],
  },
} as const;
