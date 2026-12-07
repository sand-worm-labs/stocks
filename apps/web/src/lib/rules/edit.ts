import { RULE_TYPE } from "@/constants/rules";
import type { RuleSpec } from "./spec";

// Changing a strategy's rules one at a time, the way the rules diagram does. A strategy has one of each of these, as the API insists.
// Nothing is filled in for the person: a rule exists only once they add it, with the value they give it.

type Kind = RuleSpec["type"];
export type EditableKind =
  | typeof RULE_TYPE.budget
  | typeof RULE_TYPE.maxWeight
  | typeof RULE_TYPE.minLiquidity
  | typeof RULE_TYPE.approval
  | typeof RULE_TYPE.portfolioStop
  | typeof RULE_TYPE.stopLoss
  | typeof RULE_TYPE.takeProfit
  | typeof RULE_TYPE.schedule;

type Field = { value: number; unit: "USDC" | "%" | "$" };

// What each rule can be added as: what it is called, what it says in a line, and where its number starts when the person adds it. A start is a
// suggestion in the box, which they change before it counts: adding is saying "I want this rule".
export const RULE_CHOICES: {
  type: EditableKind;
  label: string;
  hint: string;
  start?: Field;
}[] = [
  {
    type: RULE_TYPE.budget,
    label: "Budget",
    hint: "The most this strategy may put in",
    start: { value: 500, unit: "USDC" },
  },
  {
    type: RULE_TYPE.maxWeight,
    label: "Limit per stock",
    hint: "The most of it one stock may be",
    start: { value: 35, unit: "%" },
  },
  {
    type: RULE_TYPE.minLiquidity,
    label: "Liquidity floor",
    hint: "The least a stock's pool must hold",
    start: { value: 100_000, unit: "$" },
  },
  {
    type: RULE_TYPE.portfolioStop,
    label: "Portfolio stop",
    hint: "Sell everything if it falls this far from its high",
    start: { value: 25, unit: "%" },
  },
  {
    type: RULE_TYPE.stopLoss,
    label: "Stop-loss",
    hint: "Sell a stock that falls this far below what was paid",
    start: { value: 20, unit: "%" },
  },
  {
    type: RULE_TYPE.takeProfit,
    label: "Take profit",
    hint: "Sell a stock that rises this far above what was paid",
    start: { value: 30, unit: "%" },
  },
  {
    type: RULE_TYPE.approval,
    label: "Ask before buying",
    hint: "Wait for your OK on every trade",
  },
  {
    type: RULE_TYPE.schedule,
    label: "Trading days",
    hint: "Only buy on set days: every Monday, monthly, yearly",
  },
];

export const hasBudget = (rules: RuleSpec[]) =>
  rules.some(rule => rule.type === RULE_TYPE.budget);

/// The rule kinds not yet in the set, which are the ones that can be added
export const listAddableRules = (rules: RuleSpec[]) =>
  RULE_CHOICES.filter(({ type }) => !rules.some(rule => rule.type === type));

/// The number a rule is set by, as the person reads it (a share is a percent, not a fraction), or nothing for a rule that has none
export function getField(rule: RuleSpec): Field | undefined {
  switch (rule.type) {
    case RULE_TYPE.budget:
      return { value: rule.amount, unit: "USDC" };
    case RULE_TYPE.minLiquidity:
      return { value: rule.amount, unit: "$" };
    case RULE_TYPE.maxWeight:
    case RULE_TYPE.stopLoss:
    case RULE_TYPE.takeProfit:
    case RULE_TYPE.portfolioStop:
      return { value: Math.round(rule.limit * 10_000) / 100, unit: "%" };
    default:
      return undefined;
  }
}

/// A rule of this kind with this number, as the person reads it. Nothing when the number can't be a rule's (zero, or past what it can be).
export function createRule(type: Kind, value?: number): RuleSpec | undefined {
  if (type === RULE_TYPE.approval) return { type };
  // Starts at every Monday, which the person changes on the rule itself
  if (type === RULE_TYPE.schedule)
    return { type, every: "week", weekdays: [1] };
  if (value === undefined || !Number.isFinite(value) || value <= 0)
    return undefined;
  if (type === RULE_TYPE.budget || type === RULE_TYPE.minLiquidity)
    return { type, amount: value };
  if (type === RULE_TYPE.takeProfit)
    return value > 1000 ? undefined : { type, limit: value / 100 };
  if (
    type === RULE_TYPE.maxWeight ||
    type === RULE_TYPE.stopLoss ||
    type === RULE_TYPE.portfolioStop
  )
    return value > 100 ? undefined : { type, limit: value / 100 };
  return undefined;
}

/// The rules with this one added, or put in the place of the one of its kind
export function withRule(rules: RuleSpec[], rule: RuleSpec): RuleSpec[] {
  const at = rules.findIndex(({ type }) => type === rule.type);
  if (at === -1) return [...rules, rule];
  return rules.map((existing, i) =>
    i === at
      ? {
          ...rule,
          ...(existing.type === RULE_TYPE.portfolioStop &&
          rule.type === RULE_TYPE.portfolioStop &&
          existing.pause
            ? { pause: existing.pause }
            : {}),
        }
      : existing
  );
}

/// The rules without the one at this place in the list: there can be several of a kind
export const withoutRule = (rules: RuleSpec[], at: number) =>
  rules.filter((_, i) => i !== at);
