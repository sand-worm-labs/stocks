import { TOPICS, TOPIC_ALIASES } from "@/features/market/matching/topics";

export const BRIEF_GOALS = ["Growth", "Income", "Protect capital"] as const;

export const BRIEF_HORIZONS = [
  "Under 1 year",
  "1–3 years",
  "3+ years",
] as const;

export const BRIEF_THEMES = [
  "Robotics",
  "AI",
  "Chips",
  "Semiconductors",
  "Crypto",
  "Bitcoin",
  "Quantum",
  "Defense",
  "Space",
  "EV",
  "Energy",
  "Health",
  "Pharma",
  "Finance",
  "Banks",
  "Consumer",
  "Big tech",
] as const;

// Words that follow "no" or "avoid" without being something to avoid ("no more than 25%")
export const NOT_AN_EXCLUSION = [
  "more",
  "less",
  "than",
  "one",
  "any",
  "other",
  "single",
  "stock",
  "stocks",
  "company",
  "companies",
  "position",
  "positions",
  "exposure",
  "risk",
  "loss",
  "losses",
];

// A brief that asks for more than this a year is not one a stock portfolio can plan for
export const MAX_PLANNABLE_ANNUAL_RETURN = 1;

// A loss limit tighter than this is hit by an ordinary day
export const MIN_LOSS_LIMIT = 3;

// Words for a kind of company that are not a theme of their own ("oil stocks", "airlines"): every word the topics know, but the themes above.
// What each one means in terms of sector and industry is in features/market/matching/topics.ts.
const AMBIGUOUS = [
  "stocks",
  "space",
  "health",
  "technology",
  "tech",
  "medicine",
  "drugs",
];
export const SECTOR_WORDS = [
  ...Object.keys(TOPICS),
  ...Object.keys(TOPIC_ALIASES),
].filter(
  word =>
    !AMBIGUOUS.includes(word) &&
    !BRIEF_THEMES.some(theme => theme.toLowerCase() === word)
);

// Capitalised words in a list of examples that are not a company
export const NOT_A_COMPANY = [
  "similar",
  "others",
  "other",
  "etc",
  "more",
  "like",
  "and",
  "or",
  "usdc",
  "usd",
  "eur",
  "etf",
  "etfs",
  "spy",
  "s&p",
  "sp500",
  "base",
];

// Words that describe how a person wants to invest and not what in, so "random stocks" and "dividend stocks" name no kind of company
export const NOT_A_KIND = [
  "buy",
  "random",
  "good",
  "best",
  "top",
  "big",
  "large",
  "small",
  "mid",
  "growth",
  "value",
  "dividend",
  "income",
  "safe",
  "steady",
  "cheap",
  "any",
  "some",
  "all",
  "my",
  "the",
  "a",
  "an",
  "of",
  "in",
  "for",
  "and",
  "or",
  "with",
  "that",
  "pay",
  "paying",
  "profitable",
  "stable",
  "solid",
  "winning",
  "hot",
  "new",
  "other",
  "similar",
  "these",
  "those",
  "only",
  "just",
  "also",
  "which",
  "where",
  "liquid",
  "more",
  "most",
  "few",
  "many",
  "individual",
  "single",
  "listed",
  "major",
  "leading",
  "popular",
  "blue",
  "chip",
  "base",
  "tokenized",
];

// A message that opens like this asks something or orders something done, and so answers none of what the app asked for
export const ASKS_OR_ORDERS =
  /^\W*(?:(?:ok|okay|please|pls|so|and)\W+)*(?:what|why|how|when|which|who|is|are|can|could|do|does|did|should|would|will|research|search|find|explain|tell|show|list|use|run|estimate|check|compare|look|sell|remove|delete|drop|undo|change)\b/i;
// Words that say not to
export const REFUSES =
  /\b(?:don'?t|do not|never)\s+(?:set|put|add|use|invest|make)\b/i;
// A stock named beside one of these is not being picked
export const NOT_PICKING =
  /\b(?:no|not|don'?t|never|without|except|avoid|hate|dislike|remove|delete|sell|drop|exclude|take out|what|why|price)\b/i;
// A message that is a number and nothing else: the amount, when that is what is asked for
export const AMOUNT_ALONE = /^\W*\$?\s?(\d[\d,]*(?:\.\d+)?)\s?(k)?\W*$/i;
// A message about testing is for the agent: the days it names are the test's, not how long the person will hold
export const ASKS_FOR_A_TEST = /\bback[- ]?test/i;
// Taking something away, said anywhere in the message, answers nothing: "take out the 3 weeks one" sets no horizon of three weeks
export const TAKES_AWAY =
  /\b(?:take\s+(?:\S+\s+){0,4}?(?:out|off|away)|remove|delete|delet|get rid of|undo)\b/i;
