import type { SettingField } from "@/features/strategies/brief/brief.types";

export const MOST_ANSWERS = 10;
export const MOST_STOCKS_PICKED = 12;
// What a person writes under "Something else": the rows it goes in are short
export const OTHER_MAX_LENGTH = 40;
export const QUESTION_ID_MAX_LENGTH = 60;
export const SYMBOL_MAX_LENGTH = 20;

export const BUDGET_SUGGESTIONS = [100, 500, 1000];
export const LOSS_LIMIT_SUGGESTIONS = [0.1, 0.2, 0.3];
export const MAX_WEIGHT_SUGGESTIONS = [0.25, 0.35, 0.5];
// A limit of nothing would be no rule at all
export const LEAST_LIMIT = 0.01;

// What each thing asked about is called when it is spoken of
export const FIELD_LABEL: Record<SettingField, string> = {
  stocks: "Stocks",
  budget: "Budget",
  goal: "Goal",
  horizon: "Horizon",
  "portfolio-stop": "Loss limit",
  "max-weight": "Per stock",
};

// The words used when there is no model to write them
export const PLAIN_WORDING: Record<
  SettingField,
  { prompt: string; why?: string }
> = {
  stocks: { prompt: "What do you want to invest in?" },
  budget: {
    prompt: "How much USDC do you want to put in?",
    why: "The most this strategy may use. Nothing moves until you buy.",
  },
  goal: { prompt: "What do you want this strategy to do for you?" },
  horizon: { prompt: "How long will you keep money in this strategy?" },
  "portfolio-stop": {
    prompt: "How far can the whole strategy fall before it sells everything?",
  },
  "max-weight": {
    prompt: "What is the most that can go into any one stock?",
  },
};

export const GOAL_HINTS: Record<string, string> = {
  Growth: "The value going up over time",
  Income: "Regular payouts",
  "Protect capital": "Losing less matters most",
};
