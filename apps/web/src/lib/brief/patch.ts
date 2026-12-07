import { HORIZON_PHRASE } from "@/constants/brief";
import type {
  BriefChange,
  BriefFields,
  Goal,
  NamedList,
  Span,
} from "@/types/brief";
import { parseBrief } from "./parse";

const spliceText = (text: string, { start, end }: Span, replacement: string) =>
  text.slice(0, start) + replacement + text.slice(end);

const joinList = (items: string[]) =>
  items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const append = (text: string, sentence: string) => {
  const body = text.trimEnd();
  return `${body}${!body ? "" : /[.!?]$/.test(body) ? " " : ". "}${sentence}`;
};

const GOAL_WORDS: Record<Goal, { verb: string; noun: string }> = {
  Growth: { verb: "grow", noun: "growth" },
  Income: { verb: "earn income on", noun: "income" },
  "Protect capital": { verb: "protect", noun: "capital protection" },
};
const VERBS = ["grow", "protect", "preserve"];

const matchCase = (original: string, replacement: string) =>
  /^[A-Z]/.test(original)
    ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
    : replacement;

const remove = (text: string, { start, end }: Span) =>
  (
    text.slice(0, start).replace(/\s*(?:,|\band\b|&|\bor\b)\s*$/i, " ") +
    text.slice(end).replace(/^\s*[,]/, "")
  )
    .replace(
      /\b(?:with|in|into|on|around)\s+(?=(?:over|for|max|only|[.,;]|$))/gi,
      ""
    )
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;])/g, "$1")
    .trim();

function changeList(
  text: string,
  list: NamedList,
  items: string[],
  sentence: (items: string) => string
) {
  const wanted = new Set(items.map(item => item.toLowerCase()));
  const keepWanted = (names: string[]) =>
    names.filter(name => wanted.has(name.toLowerCase()));
  const added = items.filter(
    item =>
      !list.items.some(
        existing => existing.toLowerCase() === item.toLowerCase()
      )
  );

  let next = text;
  const edits: { span: Span; replacement?: string }[] = [];

  for (const { item, span } of list.hits)
    if (!wanted.has(item.toLowerCase())) edits.push({ span });

  const clause = list.clause;
  const clauseItems = clause ? [...keepWanted(clause.items), ...added] : [];
  if (clause) {
    if (clauseItems.length)
      edits.push({ span: clause.list, replacement: joinList(clauseItems) });
    else edits.push({ span: clause.whole });
  }

  for (const { span, replacement } of edits.sort(
    (first, second) => second.span.start - first.span.start
  )) {
    next =
      replacement === undefined
        ? remove(next, span)
        : spliceText(next, span, replacement);
  }

  return !clause && added.length
    ? append(next, sentence(joinList(added)))
    : next;
}

export function applyChange(
  text: string,
  fields: BriefFields,
  change: BriefChange
): string {
  switch (change.field) {
    case "goal": {
      const { goal } = fields;
      if (!goal) return append(text, `Goal: ${change.value}.`);

      // A written-out list of goals is replaced whole by the one that was picked
      if (fields.goalClause)
        return spliceText(text, fields.goalClause.list, change.value);

      const original = text.slice(goal.span.start, goal.span.end);
      const words = GOAL_WORDS[change.value];
      const written = spliceText(
        text,
        goal.span,
        matchCase(
          original,
          VERBS.includes(original.toLowerCase()) ? words.verb : words.noun
        )
      );

      return parseBrief(written).goal?.value === change.value
        ? written
        : spliceText(text, goal.span, words.noun);
    }
    case "goals": {
      const { goalClause } = fields;
      if (!change.items.length)
        return goalClause ? remove(text, goalClause.whole) : text;

      // A goal found in the words ("Grow 500 USDC") can't be edited into a list, so the list goes after it, where it wins
      const list = joinList(change.items);
      return goalClause
        ? spliceText(text, goalClause.list, list)
        : append(text, `Goal: ${list}.`);
    }
    case "horizon": {
      const phrase = HORIZON_PHRASE[change.value];
      return fields.horizon
        ? spliceText(text, fields.horizon.span, phrase)
        : append(text, `Horizon: ${phrase}.`);
    }
    case "horizon-custom": {
      const phrase = `${change.amount} ${change.unit}${change.amount === 1 ? "" : "s"}`;
      return fields.horizon
        ? spliceText(text, fields.horizon.span, phrase)
        : append(text, `Horizon: ${phrase}.`);
    }
    case "loss": {
      const phrase = `−${change.value}%`;
      return fields.loss
        ? spliceText(text, fields.loss.span, phrase)
        : append(text, `I'd panic at ${phrase}.`);
    }
    case "budget": {
      const phrase = `${change.value.toLocaleString("en-US")} USDC`;
      return fields.budget
        ? spliceText(text, fields.budget.span, phrase)
        : append(text, `Budget: ${phrase}.`);
    }
    case "include":
      return changeList(
        text,
        fields.include,
        change.items,
        items => `Include ${items}.`
      );
    case "avoid":
      return changeList(
        text,
        fields.avoid,
        change.items,
        items => `Avoid ${items}.`
      );
  }
}
