import { isDeepStrictEqual } from "node:util";

import { z } from "zod";

import { NOT_SET } from "@/features/strategies/brief/follow-up";
import { readTolerance } from "@/features/strategies/brief/parse";
import type { DesignDraft } from "@/features/strategies/design/pipeline.types";
import {
  describeRule,
  ruleSchema,
  type RuleSpec,
} from "@/features/strategies/rules/spec";
import { STOP_PAUSE_DAYS } from "@/features/strategies/design/draft-from-idea";

import {
  MAX_CHOSEN_STOCKS,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_SYMBOL_LENGTH,
  MAX_TERM_LENGTH,
  MAX_TERMS,
  MAX_TEXT_PIECE,
  MAX_URL_LENGTH,
} from "./design.constants";
import type { DesignStep } from "./types/design-step.types";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// What the agent app streams, as it says it (apps/agent/src/mastra/tools/design-events.ts). Each line is checked here before anything is kept or shown:
// a line that isn't one of these, or a rule the app wouldn't take from a person, is dropped.
const terms = z
  .array(z.string().trim().min(1).max(MAX_TERM_LENGTH))
  .max(MAX_TERMS);
const agentEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string().max(MAX_TEXT_PIECE) }),
  // Only a web address, as the page makes a link of it
  z.object({
    type: z.literal("finding"),
    text: z.string().trim().min(1).max(MAX_NOTE_LENGTH),
    url: z
      .string()
      .max(MAX_URL_LENGTH)
      .regex(/^https?:\/\/\S+$/),
  }),
  z.object({
    type: z.literal("name"),
    name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  }),
  z.object({
    type: z.literal("focus"),
    focus: z.object({
      // Left out when the idea doesn't say
      goal: z.string().trim().min(1).max(MAX_TERM_LENGTH).optional(),
      horizon: z.string().trim().min(1).max(MAX_TERM_LENGTH).optional(),
      include: terms,
      avoid: terms,
    }),
  }),
  z.object({ type: z.literal("rule"), rule: z.unknown() }),
  z.object({
    type: z.literal("note"),
    text: z.string().trim().min(1).max(MAX_NOTE_LENGTH),
  }),
  z.object({
    type: z.literal("search"),
    query: z.string().trim().min(1).max(MAX_TERM_LENGTH),
    found: z.number().int().min(0),
  }),
  z.object({
    type: z.literal("stocks"),
    symbols: z
      .array(z.string().trim().min(1).max(MAX_SYMBOL_LENGTH))
      .max(MAX_CHOSEN_STOCKS),
    reason: z.string().trim().max(MAX_NOTE_LENGTH),
  }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

// The agent's rule as the app keeps it. A loss limit gets the pause the app gives one read from an idea.
function toRule(raw: unknown): RuleSpec | undefined {
  const withPause =
    raw &&
    typeof raw === "object" &&
    "type" in raw &&
    raw.type === RULE_TYPE.portfolioStop
      ? { ...raw, pause: STOP_PAUSE_DAYS }
      : raw;
  const parsed = ruleSchema.safeParse(withPause);
  return parsed.success ? parsed.data : undefined;
}

export const toRuleStep = (rule: RuleSpec): DesignStep => ({
  type: "rule",
  rule,
  label: describeRule(rule),
});

/// One line from the agent as a step, or nothing when it can't be trusted
export function stepFromAgent(raw: unknown): DesignStep | undefined {
  const parsed = agentEventSchema.safeParse(raw);
  if (!parsed.success) return undefined;

  const event = parsed.data;
  if (event.type === "focus") {
    const { goal = NOT_SET, horizon = NOT_SET, include, avoid } = event.focus;
    return { type: "focus", goal, horizon, include, avoid };
  }
  if (event.type !== "rule") return event;
  const rule = toRule(event.rule);
  return rule && toRuleStep(rule);
}

/// A whole draft told as steps, the way the AI would have told it, so a design read by fixed rules is drawn on the page the same way
export function listDraftSteps({
  name,
  goal,
  horizon,
  include,
  avoid,
  rules,
  note,
}: DesignDraft): DesignStep[] {
  return [
    { type: "name", name },
    {
      type: "focus",
      goal: goal ?? NOT_SET,
      horizon: horizon ?? NOT_SET,
      include,
      avoid,
    },
    ...rules.map(toRuleStep),
    ...(note ? [{ type: "note" as const, text: note }] : []),
  ];
}

/// A model may file "I'd panic at −20%" as a stop-loss on each stock, which they never gave, and then they are asked for the limit they
/// did give. Unless the idea asks for a stop-loss by name, that number is the whole strategy's limit.
export function asTheIdeaSays(step: DesignStep, brief: string): DesignStep {
  if (step.type !== "rule" || step.rule.type !== RULE_TYPE.stopLoss)
    return step;
  if (/stop[- ]?loss/i.test(brief)) return step;
  const { limit } = step.rule;
  if (limit !== readTolerance(brief)) return step;
  const rule = toRule({ type: RULE_TYPE.portfolioStop, limit });
  return rule ? toRuleStep(rule) : step;
}

// A limit price is about one stock, and conditions and falls can say different things, so those may come more than once. Of every other
// kind the first stands.
function isSameRule(kept: RuleSpec, added: RuleSpec) {
  if (kept.type !== added.type) return false;
  if ("symbol" in kept && "symbol" in added)
    return kept.symbol.toLowerCase() === added.symbol.toLowerCase();
  if ("condition" in kept || kept.type === RULE_TYPE.sellOnFall)
    return isDeepStrictEqual(kept, added);
  return true;
}

const isNewTo = (rules: RuleSpec[], added: RuleSpec) =>
  !rules.some(kept => isSameRule(kept, added));

// The draft as the steps so far have made it
export type PartialDraft = Partial<Omit<DesignDraft, "rules" | "by">> & {
  rules: RuleSpec[];
  said: string;
  // A step was taken since the last words, so the next ones start what is said afresh
  hasActed?: boolean;
};

export const emptyDraft = (): PartialDraft => ({ rules: [], said: "" });

// What is kept as the AI's words is its closing ones: the lines it says before each step are shown while it works, and read as noise after
export function applyStep(draft: PartialDraft, step: DesignStep): PartialDraft {
  if (step.type !== "text") return { ...withStep(draft, step), hasActed: true };
  const said = draft.hasActed ? step.text : draft.said + step.text;
  return { ...draft, said, hasActed: false };
}

function withStep(draft: PartialDraft, step: DesignStep): PartialDraft {
  switch (step.type) {
    case "name":
      return { ...draft, name: step.name };
    case "focus":
      return {
        ...draft,
        goal: step.goal,
        horizon: step.horizon,
        include: step.include,
        avoid: step.avoid,
      };
    case "rule":
      if (!isNewTo(draft.rules, step.rule)) return draft;
      return { ...draft, rules: [...draft.rules, step.rule] };
    case "note":
      return { ...draft, note: step.text };
    case "stocks":
      return { ...draft, symbols: [...new Set(step.symbols)] };
    default:
      return draft;
  }
}

/// Whether a step changes the draft, and so is worth passing on. A rule already said changes nothing and isn't shown.
export const isDraftChange = (draft: PartialDraft, step: DesignStep) =>
  step.type !== "rule" || isNewTo(draft.rules, step.rule);

// An amount the idea says to put in is never asked for again, even when the AI added other rules and not that one. A number the AI gave
// another rule is not it: "buy Apple under $200" is a price.
function findLeftOutBudget(kept: RuleSpec[], read: RuleSpec[]) {
  const budget = read.find(rule => rule.type === RULE_TYPE.budget);
  if (!budget || !isNewTo(kept, budget)) return [];
  const isOtherNumber = kept.some(rule =>
    Object.values(rule).includes(budget.amount)
  );
  return isOtherNumber ? [] : [budget];
}

// Nor is the fall they said they couldn't take
function findLeftOutTolerance(kept: RuleSpec[], limit?: number) {
  if (limit === undefined) return [];
  if (kept.some(rule => rule.type === RULE_TYPE.portfolioStop)) return [];
  const rule = toRule({ type: RULE_TYPE.portfolioStop, limit });
  return rule ? [rule] : [];
}

// The goal or horizon as said, or nothing when the AI marked it as not set
const toStatedValue = (value?: string) => (value === NOT_SET ? undefined : value);

/// What the AI left out, from the draft read by fixed rules: the steps to tell for it, and the whole draft with them in
export function fillFromFallback(
  draft: PartialDraft,
  fallback: DesignDraft,
  tolerance?: number
) {
  const missingRules = draft.rules.length
    ? [
        ...findLeftOutBudget(draft.rules, fallback.rules),
        ...findLeftOutTolerance(draft.rules, tolerance),
      ]
    : fallback.rules;
  const missing: DesignStep[] = [
    ...(draft.name ? [] : [{ type: "name" as const, name: fallback.name }]),
    ...(draft.include
      ? []
      : listDraftSteps(fallback).filter(({ type }) => type === "focus")),
    ...missingRules.map(toRuleStep),
    ...(draft.note || !fallback.note
      ? []
      : [{ type: "note" as const, text: fallback.note }]),
  ];
  const complete = missing.reduce(applyStep, draft);
  const by = isByAi(draft) ? "ai" : fallback.by;
  return { missing, draft: { ...completeDraft(complete, fallback), by } };
}

// The design is the AI's when it read the idea itself: it said what to build around, or chose the stocks
const isByAi = (draft: PartialDraft) =>
  Boolean(draft.symbols) || Boolean(draft.include);

function completeDraft(
  draft: PartialDraft,
  fallback: DesignDraft
): Omit<DesignDraft, "by"> {
  return {
    name: draft.name ?? fallback.name,
    rules: draft.rules,
    goal: toStatedValue(draft.goal) ?? fallback.goal,
    horizon: toStatedValue(draft.horizon) ?? fallback.horizon,
    include: draft.include ?? fallback.include,
    avoid: draft.avoid ?? fallback.avoid,
    symbols: draft.symbols,
    note: draft.note,
  };
}
