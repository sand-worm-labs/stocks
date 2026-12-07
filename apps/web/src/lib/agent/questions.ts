import { formatAmount } from "@/lib/format";
import { readAmount } from "@/lib/portfolios/amount";
import type {
  AgentMessage,
  Answer,
  AnswerValue,
  Question,
} from "@/types/agent";

// A card of questions as the person fills it in. A draft is what is in a question's field: the text typed or picked, or for stocks the
// symbols ticked. Nothing here changes anything; the API checks every answer again.

export type Draft = string | string[];
export type Drafts = Record<string, Draft | undefined>;
export type Reading = { value: AnswerValue } | { error: string };

// The same limits as the API's (features/agent/questions/question.constants.ts)
export const OTHER_MAX_LENGTH = 40;
export const MOST_STOCKS_PICKED = 12;

/// The newest card still waiting for answers
export function openCard(messages: AgentMessage[]) {
  const cards = messages.flatMap(({ blocks }) =>
    blocks.flatMap(block =>
      block.type === "questions" && block.status === "open" ? [block] : []
    )
  );
  return cards.at(-1);
}

export const asPercentText = (fraction: number) =>
  String(Math.round(fraction * 10_000) / 100);

// A recommendation is filled in, ready to be changed. An amount of money never is: how much to put in is the person's to say.
function draftFrom({ input, recommendation }: Question): Draft | undefined {
  if (!recommendation || input.kind === "money") return undefined;
  const { value } = recommendation;
  if (input.kind === "percent") return asPercentText(Number(value));
  if (input.kind === "stocks") return Array.isArray(value) ? value : undefined;
  return String(value);
}

export const createInitialDrafts = (questions: Question[]): Drafts =>
  Object.fromEntries(questions.map(each => [each.id, draftFrom(each)]));

function readPercent(text: string, min: number, max: number): Reading {
  const percent = Number(text.replace(",", "."));
  if (!text.trim() || !Number.isFinite(percent))
    return { error: "Enter a percentage" };
  const value = Math.round(percent * 100) / 10_000;
  if (value < min || value > max)
    return {
      error: `Between ${asPercentText(min)}% and ${asPercentText(max)}%`,
    };
  return { value };
}

/// A draft as the answer it gives, or why it doesn't give one yet
export function readDraft(
  { input }: Question,
  draft: Draft | undefined
): Reading {
  const text = typeof draft === "string" ? draft : "";
  switch (input.kind) {
    case "money": {
      const max = input.max ?? Number.MAX_SAFE_INTEGER;
      const { amount, error } = readAmount(text, { min: input.min, max });
      if (amount === undefined) return { error: error ?? "Enter an amount" };
      return { value: Math.round(amount * 100) / 100 };
    }
    case "percent":
      return readPercent(text, input.min, input.max);
    case "choice": {
      const value = text.trim();
      if (!value) return { error: "Pick one, or write your own" };
      const isOffered = input.options.some(option => option.value === value);
      if (!isOffered && value.length > OTHER_MAX_LENGTH)
        return { error: `Keep it to ${OTHER_MAX_LENGTH} characters` };
      return { value };
    }
    case "stocks": {
      const symbols = Array.isArray(draft) ? draft : [];
      if (!symbols.length) return { error: "Pick at least one" };
      if (symbols.length > MOST_STOCKS_PICKED)
        return { error: `Pick ${MOST_STOCKS_PICKED} at most` };
      return { value: symbols };
    }
  }
}

/// How a draft reads on the review, or nothing when the question was skipped or left unfinished
export function describeDraft(question: Question, draft: Draft | undefined) {
  const reading = readDraft(question, draft);
  if ("error" in reading) return undefined;
  const { value } = reading;
  switch (question.input.kind) {
    case "money":
      return `${formatAmount(Number(value))} ${question.input.currency}`;
    case "percent":
      return `${asPercentText(Number(value))}%`;
    case "choice": {
      const option = question.input.options.find(each => each.value === value);
      return option?.label ?? String(value);
    }
    case "stocks":
      return (value as string[]).join(", "); // readDraft gives symbols for stocks
  }
}

export const toAnswers = (questions: Question[], drafts: Drafts): Answer[] =>
  questions.flatMap(question => {
    const reading = readDraft(question, drafts[question.id]);
    if ("error" in reading) return [];
    return [{ questionId: question.id, value: reading.value }];
  });
