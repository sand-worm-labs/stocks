import { z } from "zod";
import { CONDITION_MODE, RULE_TYPE } from "./rules.constants";

// What designing a strategy streams back, one JSON object a line, in the order it happens. The API reads these (its design/agent-stream),
// checks each, keeps it and passes it on to the page. A new kind of step is a new member here and a tool in tools.ts.

export const RULE_TYPES = Object.values(RULE_TYPE);

// A rule as the model writes it. It is flat, not one shape a type, as every model provider takes a flat tool input; what each type
// needs is checked when it is called (rule-check.ts), and the API checks it again against the real rules.
export const ruleInputSchema = z.object({
  type: z.enum(RULE_TYPES),
  amount: z
    .number()
    .positive()
    .optional()
    .describe(
      "In USDC. Only for budget, min-liquidity, max-per-buy and max-invested."
    ),
  limit: z
    .number()
    .positive()
    .optional()
    .describe(
      "A fraction, so 0.2 is 20%. Only for max-weight, stop-loss, take-profit, portfolio-stop and trailing-stop."
    ),
  every: z
    .enum(["day", "week", "month", "quarter", "year"])
    .optional()
    .describe("Only for schedule: how often it may buy."),
  interval: z
    .number()
    .int()
    .min(1)
    .max(52)
    .optional()
    .describe("Only for schedule: 2 is every second week, month and so on."),
  weekdays: z
    .array(z.number().int().min(1).max(7))
    .max(7)
    .optional()
    .describe("Only for a weekly schedule: 1 is Monday, 7 is Sunday."),
  day: z
    .number()
    .int()
    .min(1)
    .max(31)
    .optional()
    .describe(
      "Only for a monthly, quarterly or yearly schedule: the day of the month. 31 is the last day."
    ),
  month: z
    .number()
    .int()
    .min(1)
    .max(12)
    .optional()
    .describe("Only for a yearly schedule: 1 is January."),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe(
      "Only for a schedule with interval over 1: the date to count from, as 2026-12-07."
    ),
  symbol: z
    .string()
    .max(32)
    .optional()
    .describe("Only for limit-buy and limit-sell: the stock's ticker."),
  price: z
    .number()
    .positive()
    .optional()
    .describe(
      "Only for limit-buy and limit-sell: the price of one token, in USDC."
    ),
  fall: z
    .number()
    .positive()
    .optional()
    .describe(
      "A fraction. For buy-dip, how far below its high; for sell-on-fall, how far below the price the days ago."
    ),
  by: z
    .enum(["momentum", "trend", "volatility", "quality", "value", "score"])
    .optional()
    .describe(
      "Only for pick-top (momentum: 12-month return; trend: furthest above the 200-day average; volatility: calmest; quality: most gross profit for its assets; value: most earnings for its price; score: highest on the scorecard, its price, business and value together) and split (volatility)."
    ),
  count: z
    .number()
    .int()
    .min(1)
    .max(12)
    .optional()
    .describe("Only for pick-top: how many stocks to hold, fewer than chosen."),
  weights: z
    .object({
      price: z.number().int().min(0).max(2).optional(),
      business: z.number().int().min(0).max(2).optional(),
      value: z.number().int().min(0).max(2).optional(),
    })
    .optional()
    .describe(
      "Only for pick-top by score, and only when the person said what matters more to them: 0 leaves a part out, 2 counts it twice over."
    ),
  days: z
    .number()
    .int()
    .min(1)
    .max(1000)
    .optional()
    .describe(
      "For buy-dip (the trading days the high is taken over), sell-on-fall (the trading days the fall is measured over: 5 a week, 21 a month) and min-hold."
    ),
  share: z
    .number()
    .positive()
    .optional()
    .describe(
      "Only for sell-on-fall: how much of the stock to sell, as a fraction. Leave out for all of it."
    ),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe("Only for sell-by: the date, as 2027-03-31."),
  mode: z
    .enum([CONDITION_MODE.never, CONDITION_MODE.only])
    .optional()
    .describe(
      "Only for condition: never buy while it is true, or only buy while it is."
    ),
  // Nested conditions are not a flat input, so any object is taken here and its shape is checked when the tool is called
  condition: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      'Only for condition, buy-when and sell-when. Either {"left": {"symbol", "indicator"}, "op": ">" or "<", "right": {"symbol", "indicator"} or {"value"}}, or {"all": [conditions]} or {"any": [conditions]}. An indicator is {"kind": "price"}, or {"kind", "days"} with kind sma, ema, sma-return, rsi, return, volatility, drawdown or std-price.'
    ),
});
export type RuleInput = z.infer<typeof ruleInputSchema>;

export const focusInputSchema = z.object({
  goal: z
    .string()
    .max(40)
    .optional()
    .describe(
      "A word or two, such as Growth, Income or Protect capital. Leave out unless the idea says it."
    ),
  horizon: z
    .enum(["Under 1 year", "1–3 years", "3+ years"])
    .optional()
    .describe(
      "How long the money is meant to be invested. Leave out unless the idea says it."
    ),
  include: z
    .array(z.string().max(40))
    .max(8)
    .describe(
      "What the person wants to invest in, in a word or two each, as they meant it: themes, sectors or companies, such as social media, AI chips or Nvidia"
    ),
  avoid: z
    .array(z.string().max(40))
    .max(8)
    .describe("What to keep out, the same way"),
});
export type FocusInput = z.infer<typeof focusInputSchema>;

export type DesignEvent =
  // Words the model says as it works, a piece at a time
  | { type: "text"; text: string }
  // One thing the web said about the idea, with the page it came from. Research comes before any rule.
  | { type: "finding"; text: string; url: string }
  | { type: "name"; name: string }
  | { type: "focus"; focus: FocusInput }
  | { type: "rule"; rule: RuleInput }
  | { type: "note"; text: string }
  // A search of the stocks on Base, and how many it found
  | { type: "search"; query: string; found: number }
  // The stocks chosen for the strategy, by ticker, and why
  | { type: "stocks"; symbols: string[]; reason: string }
  | { type: "done" }
  | { type: "error"; message: string };

export type Emit = (event: DesignEvent) => void;
