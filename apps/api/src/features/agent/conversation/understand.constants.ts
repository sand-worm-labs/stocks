// How a message is read into what the person wants. This is the place to teach the chat a new way of saying something:
// each entry is a pattern over the lower-cased message, and the order they are tried in is in understand.ts, not here.
export const WORDS = {
  close:
    /\b(close (it|this|the strategy)|stop trading|shut (it )?down|wind (it )?down|end (it|the strategy|trading))\b/,
  deleteIt: /\b(delete|trash|get rid of|remove (it|this|the strategy))\b/,
  sell: /\b(sell|exit|liquidate|dump|cash out|close out)\b/,
  everything:
    /\b(everything|all of it|every stock|all (of )?(my|the) (stocks|holdings|positions))\b/,
  takeOut: /\b(withdraw|take (it |some |money )?(out|off)|remove)\b/,
  buyMore:
    /\b(buy|more|increase|raise|bigger|overweight|boost|top up|put|invest|add|go)\b/,
  addFunds:
    /\b(add|deposit|put in|put|top up|fund|invest|contribute|transfer)\b/,
  changeRules:
    /\b(change|raise|lower|loosen|tighten|edit|update|remove|drop|delete|set|add|make)\b.*\b(rules?|caps?|limits?|stop[- ]?loss|take[- ]?profit|budget|liquidity)\b|\b(stop[- ]?loss|take[- ]?profit)\b/,
  changeStocks:
    /\b(swap|replace|switch)\b|\b(add|include)\b.*\b(another|a (\w+ )?stock)\b|\bfifth stock\b/,
  rules: /\b(rules?|limits?|caps?|allowed|constraints?|stop)\b/,
  research: /\b(research|backtest|results?|verdict|findings?|tested|test)\b/,
  cash: /\bcash\b/,
  holdings:
    /\b(hold|holding|holdings|own|owns|positions?|stocks?|allocation|weights?|what('s| is) in)\b/,
  standing:
    /\b(how|doing|perform\w*|worth|value|profit|gains?|returns?|status|up|down|loss|losing|making)\b/,
  help: /\b(help|what can you|what do you do|can you)\b/,
} as const;

import type { Intent } from "./understand";

// What moves money or ends the strategy. A person is shown the step and confirms it before it is done.
export const MONEY_INTENTS: Intent["kind"][] = [
  "add-funds",
  "take-out-cash",
  "sell",
  "more-of",
  "close",
];

// A share said in words, as a fraction of what is held
export const SHARES: [RegExp, number][] = [
  [/\b(half)\b/, 0.5],
  [/\b(quarter)\b/, 0.25],
  [/\b(third)\b/, 1 / 3],
  [/\b(all|everything|entire|whole|completely)\b/, 1],
];

// "40%" or "40 percent" is a share; a plain number is money
export const PERCENT = /(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/;
export const MONEY =
  /(?:\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k\b)?(?!\s*(?:%|percent|per cent))/;
// "5k" is five thousand
export const THOUSAND = 1000;

// Company names that start with these say nothing of which company it is
export const NOT_A_NAME = new Set([
  "the",
  "inc",
  "corp",
  "class",
  "co",
  "ltd",
  "plc",
  "group",
  "holdings",
]);

// Short tickers that are also words people write ("sell all", "buy now"), which would name a stock nobody meant
export const EVERYDAY_WORDS = new Set([
  "all",
  "now",
  "new",
  "one",
  "low",
  "big",
  "key",
  "has",
  "out",
  "can",
  "add",
  "buy",
  "put",
  "hold",
  "half",
  "cash",
  "more",
  "best",
  "good",
  "next",
  "real",
  "true",
  "cap",
]);

// A ticker or a name shorter than this is too easily found inside other words to say which stock was meant
export const SHORTEST_NAME = 3;
