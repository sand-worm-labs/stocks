import { escapeRegExp } from "@/common/utils/regexp";
import { underlyingTicker } from "@/features/market/stock";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { ruleSchema } from "@/features/strategies/rules/spec";
import { STOP_PAUSE_DAYS } from "@/features/strategies/design/draft-from-idea";
import type { StrategyRow } from "@/features/strategies/types/rules.types";
import { listSymbols } from "@/features/strategies/language/evaluate";
import type { Market } from "@/features/strategies/design/pipeline.types";
import type { Strategy } from "@/features/strategies/types/strategy.types";
import type { SettingField } from "./brief.types";
import { findNamedItems } from "./idea-coverage";
import {
  AMOUNT_ALONE,
  ASKS_FOR_A_TEST,
  ASKS_OR_ORDERS,
  NOT_PICKING,
  REFUSES,
  TAKES_AWAY,
} from "./brief.constants";
import { findMentionedStocks, toShortName } from "./mentioned";
import { parseBrief } from "./parse";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// What the summary says for something nobody chose. Nothing is ever filled in for the person.
export const NOT_SET = "Not set";
export const HORIZON_ROW = "Horizon";
export const GOAL_ROW = "Goal";
export const INCLUDE_ROW = "Include";

export type Settings = {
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
  !strategy || listSymbols(strategy.root).length > 0;

// The things a person should have chosen before the rules are confirmed, in the order they are asked
const SETTINGS: {
  field: SettingField;
  isSet: (settings: Settings) => boolean;
}[] = [
  { field: "stocks", isSet: hasStocks },
  {
    field: "budget",
    isSet: ({ rules }) => has(rules, RULE_TYPE.budget),
  },
  { field: "goal", isSet: ({ summary }) => hasRow(summary, GOAL_ROW) },
  { field: "horizon", isSet: ({ summary }) => hasRow(summary, HORIZON_ROW) },
  {
    field: "portfolio-stop",
    isSet: ({ rules }) => has(rules, RULE_TYPE.portfolioStop),
  },
  {
    field: "max-weight",
    isSet: ({ rules }) => has(rules, RULE_TYPE.maxWeight),
  },
];

export const findMissingFields = (settings: Settings) =>
  SETTINGS.filter(({ isSet }) => !isSet(settings)).map(({ field }) => field);

export const isMissingSettings = (settings: Settings) =>
  findMissingFields(settings).length > 0;

function readRules(text: string): RuleSpec[] {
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

function readLoneAmount(text: string): RuleSpec[] {
  const [, digits, thousands] = AMOUNT_ALONE.exec(text) ?? [];
  if (!digits) return [];
  const amount = Number(digits.replace(/,/g, "")) * (thousands ? 1_000 : 1);
  return amount > 0 ? [{ type: RULE_TYPE.budget, amount }] : [];
}

/// What something the person typed settles: only what was still not set, so it never changes a rule the person already has. Nothing when the
/// reply settles none of it, or is a question of the person's own.
export function readAnswers(
  text: string,
  settings: Settings,
  market?: Market
): Answers | undefined {
  const isForTheAgent =
    text.includes("?") ||
    [ASKS_OR_ORDERS, ASKS_FOR_A_TEST, REFUSES, TAKES_AWAY].some(says =>
      says.test(text)
    );
  if (isForTheAgent) return undefined;

  const read = [...readRules(text), ...readLoneAmount(text)];
  const rules = read.filter(({ type }) => !has(settings.rules, type));
  const fields = parseBrief(text);
  const goal = hasRow(settings.summary, GOAL_ROW)
    ? undefined
    : fields.goal?.value;
  const horizon = hasRow(settings.summary, HORIZON_ROW)
    ? undefined
    : fields.horizon?.value;
  const isPicking = !hasStocks(settings) && !NOT_PICKING.test(text);
  const named = isPicking ? readStockNames(text, market) : [];
  const include = named.length ? named : undefined;
  return rules.length || goal || horizon || include
    ? { rules, goal, horizon, include }
    : undefined;
}

// A company named outright is that company alone: "Bloom Energy" asks for one stock, not for everything in energy
function readStockNames(text: string, market?: Market) {
  if (!market) return findNamedItems(text);
  const mentioned = findMentionedStocks(text, market);
  const companies = market.stocks.filter(({ symbol }) =>
    mentioned.includes(symbol)
  );
  const rest = companies.reduce(withoutCompany, text);
  return [...new Set([...findNamedItems(rest), ...mentioned])];
}

function withoutCompany(text: string, { symbol, name }: Market["stocks"][0]) {
  const words = [toShortName(name), symbol, underlyingTicker(symbol)];
  return words.reduce((rest, word) => {
    const whole = String.raw`(?<![\w])${escapeRegExp(word)}(?![\w])`;
    return rest.replace(new RegExp(whole, "gi"), " ");
  }, text);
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
