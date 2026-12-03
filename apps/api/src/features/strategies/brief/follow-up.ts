import type { RuleSpec } from "@/features/strategies/rules/spec";
import { ruleSchema } from "@/features/strategies/rules/spec";
import { STOP_PAUSE_DAYS } from "@/features/strategies/design/draft-from-idea";
import type { StrategyRow } from "@/features/strategies/types/rules.types";
import { symbolsOf } from "@/features/strategies/language/evaluate";
import type { Market } from "@/features/strategies/design/pipeline.types";
import type { Strategy } from "@/features/strategies/types/strategy.types";
import { namedBy } from "./idea-coverage";
import { mentionedStocks } from "./mentioned";
import { parseBrief } from "./parse";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// What the summary says for something nobody chose. Nothing is ever filled in for the person.
export const NOT_SET = "Not set";
export const HORIZON_ROW = "Horizon";
export const GOAL_ROW = "Goal";
export const INCLUDE_ROW = "Include";

type Settings = {
  rules: RuleSpec[];
  summary: StrategyRow[];
  strategy?: Strategy;
};

export type Answers = {
  rules: RuleSpec[];
  goal?: string;
  horizon?: string;
  include?: string[];
};

const has = (rules: RuleSpec[], type: RuleSpec["type"]) =>
  rules.some(rule => rule.type === type);

const hasRow = (summary: StrategyRow[], row: string) =>
  summary.some(({ label, value }) => label === row && value !== NOT_SET);

const hasStocks = ({ strategy }: Settings) =>
  !strategy || symbolsOf(strategy.root).length > 0;

// The things a person should have chosen before the rules are confirmed, each with how it is asked
const SETTINGS = [
  { isSet: hasStocks, ask: "**Include**: what do you want to invest in?" },
  {
    isSet: ({ rules }: Settings) => has(rules, RULE_TYPE.budget),
    ask: "**Budget**: how much USDC do you want to invest?",
  },
  {
    isSet: ({ summary }: Settings) => hasRow(summary, GOAL_ROW),
    ask: "**Goal**: what do you want from it, such as growth or income?",
  },
  {
    isSet: ({ summary }: Settings) => hasRow(summary, HORIZON_ROW),
    ask: "**Horizon**: how long will you keep the money in?",
  },
  {
    isSet: ({ rules }: Settings) => has(rules, RULE_TYPE.portfolioStop),
    ask: "**Loss limit**: how far can the whole strategy fall before it sells everything?",
  },
  {
    isSet: ({ rules }: Settings) => has(rules, RULE_TYPE.maxWeight),
    ask: "**Per stock**: what is the most that can go into any one stock?",
  },
];

const missingFrom = (settings: Settings) =>
  SETTINGS.filter(({ isSet }) => !isSet(settings));

export const isMissingSettings = (settings: Settings) =>
  missingFrom(settings).length > 0;

/// What to ask for what is still not set, or nothing when it all is
export function followUpQuestion(settings: Settings) {
  const missing = missingFrom(settings);
  if (!missing.length) return undefined;

  const questions = missing.map(({ ask }) => `- ${ask}`).join("\n");
  return `I haven't chosen these for you. Tell me before you confirm:\n\n${questions}\n\nYou can answer in one message, written like this: “500 USDC in big tech, to grow over 3 years, sell everything at −20%, max 30% per stock”, with your own choices.`;
}

function rulesIn(text: string): RuleSpec[] {
  const { budget, loss, maxPerStock } = parseBrief(text);
  const read = [
    budget && { type: RULE_TYPE.budget, amount: budget.value },
    maxPerStock && {
      type: RULE_TYPE.maxWeight,
      limit: maxPerStock.value / 100,
    },
    loss && {
      type: RULE_TYPE.portfolioStop,
      limit: loss.value / 100,
      pause: STOP_PAUSE_DAYS,
    },
  ];
  // A number no rule can hold (a 200% limit) is left unset, and so is asked for again
  return read.flatMap(rule => {
    const checked = ruleSchema.safeParse(rule);
    return checked.success ? [checked.data] : [];
  });
}

/// What a reply to the follow-up settles: only what was still not set, so it never changes a rule the person already has. Nothing when the
/// reply settles none of it, or is a question of the person's own.
export function answersIn(
  text: string,
  settings: Settings,
  market?: Market
): Answers | undefined {
  if (text.includes("?")) return undefined;

  const rules = rulesIn(text).filter(({ type }) => !has(settings.rules, type));
  const fields = parseBrief(text);
  const goal = hasRow(settings.summary, GOAL_ROW)
    ? undefined
    : fields.goal?.value;
  const horizon = hasRow(settings.summary, HORIZON_ROW)
    ? undefined
    : fields.horizon?.value;
  const mentioned = market ? mentionedStocks(text, market) : [];
  const named = hasStocks(settings) ? [] : [...namedBy(text), ...mentioned];
  const include = named.length ? named : undefined;
  return rules.length || goal || horizon || include
    ? { rules, goal, horizon, include }
    : undefined;
}

export function withRow(
  summary: StrategyRow[],
  label: string,
  value: string
): StrategyRow[] {
  const row = { label, value };
  if (!summary.some(each => each.label === label)) return [...summary, row];
  return summary.map(each => (each.label === label ? row : each));
}
