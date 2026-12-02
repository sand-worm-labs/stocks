import { z } from "zod";

// What designing a strategy streams back, one JSON object a line, in the order it happens. The API reads these (its design/agent-stream),
// checks each, keeps it and passes it on to the page. A new kind of step is a new member here and a tool in tools.ts.

export const RULE_TYPES = [
  "budget",
  "max-weight",
  "min-liquidity",
  "approval",
  "stop-loss",
  "take-profit",
  "portfolio-stop",
] as const;

// A rule as the model writes it. It is flat, not one shape a type, as every model provider takes a flat tool input; what each type
// needs is checked when it is called (tools.ts), and the API checks it again against the real rules.
export const ruleInputSchema = z.object({
  type: z.enum(RULE_TYPES),
  amount: z
    .number()
    .positive()
    .optional()
    .describe("In USDC. Only for budget and min-liquidity."),
  limit: z
    .number()
    .positive()
    .optional()
    .describe(
      "A fraction, so 0.2 is 20%. Only for max-weight, stop-loss, take-profit and portfolio-stop."
    ),
});
export type RuleInput = z.infer<typeof ruleInputSchema>;

export const focusInputSchema = z.object({
  goal: z
    .string()
    .max(40)
    .describe("A word or two, such as Growth, Income or Protect capital"),
  horizon: z
    .enum(["Under 1 year", "1–3 years", "3+ years"])
    .describe("How long the money is meant to be invested"),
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
