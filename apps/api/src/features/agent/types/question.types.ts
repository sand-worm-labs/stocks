import type { SettingField } from "@/features/strategies/brief/brief.types";

// A question the agent asks with its answers offered, drawn as a card the person picks from. A new way of answering is a new member of
// `QuestionInput`, a check for it in questions/check-answers.ts and a component for it in the web app.

export type QuestionOption = { value: string; label: string; hint?: string };

export type QuestionInput =
  // `allowsOther` lets the person write their own instead of picking
  | { kind: "choice"; options: QuestionOption[]; allowsOther: boolean }
  // One or more of the stocks on Base, by symbol
  | { kind: "stocks"; options: QuestionOption[] }
  | {
      kind: "money";
      currency: "USDC";
      min: number;
      max?: number;
      suggestions: number[];
    }
  // Fractions, so 0.2 is 20%
  | { kind: "percent"; min: number; max: number; suggestions: number[] };

export type AnswerValue = string | number | string[];

export type Question = {
  id: string;
  // What an answer changes
  field: SettingField;
  prompt: string;
  why?: string;
  input: QuestionInput;
  // Selected when the card opens, and saved only if the person applies it. Never on a budget.
  recommendation?: { value: AnswerValue; reason?: string };
};

export type Answer = { questionId: string; value: AnswerValue };

export type QuestionSetStatus = "open" | "answered" | "skipped" | "superseded";

// As it is kept with its message
export type QuestionSet = { items: Question[]; status: QuestionSetStatus };
