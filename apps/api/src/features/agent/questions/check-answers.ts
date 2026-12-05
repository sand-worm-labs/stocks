import {
  type Answers,
  findMissingFields,
  type Settings,
} from "@/features/strategies/brief/follow-up";
import { STOP_PAUSE_DAYS } from "@/features/strategies/design/draft-from-idea";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import { ruleSchema } from "@/features/strategies/rules/spec";

import type { Answer, AnswerValue, Question } from "../types/question.types";
import {
  FIELD_LABEL,
  MOST_STOCKS_PICKED,
  OTHER_MAX_LENGTH,
} from "./question.constants";

export type CheckedAnswers = { answers: Answers } | { error: string };

// The questions that still stand: what was chosen some other way since is no longer asked
export function findStillAsked(items: Question[], settings: Settings) {
  const missing = findMissingFields(settings);
  return items.filter(({ field }) => missing.includes(field));
}

// Why a value doesn't answer its question, or nothing when it does
function findAnswerProblem({ input }: Question, value: AnswerValue) {
  switch (input.kind) {
    case "money":
    case "percent": {
      if (typeof value !== "number" || !Number.isFinite(value))
        return "needs a number";
      const isInRange =
        value >= input.min && value <= (input.max ?? Number.MAX_SAFE_INTEGER);
      return isInRange ? undefined : "is out of range";
    }
    case "choice": {
      if (typeof value !== "string" || !value.trim()) return "needs an answer";
      const isOffered = input.options.some(option => option.value === value);
      if (isOffered) return undefined;
      if (!input.allowsOther) return "is not one of the choices";
      return value.trim().length > OTHER_MAX_LENGTH ? "is too long" : undefined;
    }
    case "stocks": {
      if (!Array.isArray(value) || !value.length) return "needs a stock";
      if (value.length > MOST_STOCKS_PICKED) return "has too many stocks";
      const isOffered = value.every(symbol =>
        input.options.some(option => option.value === symbol)
      );
      return isOffered ? undefined : "has a stock that is not on Base";
    }
  }
}

function toRule({ field }: Question, value: number) {
  switch (field) {
    case "budget":
      return { type: RULE_TYPE.budget, amount: value };
    case "max-weight":
      return { type: RULE_TYPE.maxWeight, limit: value };
    case "portfolio-stop":
      return {
        type: RULE_TYPE.portfolioStop,
        limit: value,
        pause: STOP_PAUSE_DAYS,
      };
    default:
      return undefined;
  }
}

function add(
  answers: Answers,
  question: Question,
  value: AnswerValue
): Answers {
  if (question.field === "goal")
    return { ...answers, goal: String(value).trim() };
  if (question.field === "horizon")
    return { ...answers, horizon: String(value).trim() };
  if (question.field === "stocks")
    return { ...answers, include: value as string[] }; // checked above to be symbols
  const rule = ruleSchema.parse(toRule(question, value as number)); // checked above to be a number
  return { ...answers, rules: [...answers.rules, rule] };
}

/// What the person's picks set. All of them are checked before any is taken, so a bad one saves nothing. `items` are the questions as
/// asked, and `open` the ones still standing: an answer to one that was settled since is left out, so it never overwrites the newer value.
export function checkAnswers(
  items: Question[],
  open: Question[],
  given: Answer[]
): CheckedAnswers {
  let answers: Answers = { rules: [] };
  for (const { questionId, value } of given) {
    const question = items.find(({ id }) => id === questionId);
    if (!question) return { error: "That question wasn't asked" };
    if (!open.some(({ id }) => id === questionId)) continue;
    const problem = findAnswerProblem(question, value);
    if (problem) return { error: `${FIELD_LABEL[question.field]} ${problem}` };
    answers = add(answers, question, value);
  }
  return { answers };
}
