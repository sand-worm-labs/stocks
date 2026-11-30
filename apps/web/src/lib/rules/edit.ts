import type { RuleSpec } from "./spec"

// Changing a strategy's rules one at a time, the way the rules diagram does. A strategy has one of each of these, as the API insists.
// Nothing is filled in for the person: a rule exists only once they add it, with the value they give it.

type Kind = RuleSpec["type"]
export type EditableKind = "budget" | "max-weight" | "min-liquidity" | "approval" | "portfolio-stop" | "stop-loss" | "take-profit"

type Field = { value: number; unit: "USDC" | "%" | "$" }

// What each rule can be added as: what it is called, what it says in a line, and where its number starts when the person adds it. A start is a
// suggestion in the box, which they change before it counts: adding is saying "I want this rule".
export const RULE_CHOICES: { type: EditableKind; label: string; hint: string; start?: Field }[] = [
  { type: "budget", label: "Budget", hint: "The most this strategy may put in", start: { value: 500, unit: "USDC" } },
  { type: "max-weight", label: "Limit per stock", hint: "The most of it one stock may be", start: { value: 35, unit: "%" } },
  { type: "min-liquidity", label: "Liquidity floor", hint: "The least a stock's pool must hold", start: { value: 100_000, unit: "$" } },
  { type: "portfolio-stop", label: "Portfolio stop", hint: "Sell everything if it falls this far from its high", start: { value: 25, unit: "%" } },
  { type: "stop-loss", label: "Stop-loss", hint: "Sell a stock that falls this far below what was paid", start: { value: 20, unit: "%" } },
  { type: "take-profit", label: "Take profit", hint: "Sell a stock that rises this far above what was paid", start: { value: 30, unit: "%" } },
  { type: "approval", label: "Ask before buying", hint: "Wait for your OK on every trade" },
]

export const hasBudget = (rules: RuleSpec[]) => rules.some((rule) => rule.type === "budget")

/// The rule kinds not yet in the set, which are the ones that can be added
export const addable = (rules: RuleSpec[]) => RULE_CHOICES.filter(({ type }) => !rules.some((rule) => rule.type === type))

/// The number a rule is set by, as the person reads it (a share is a percent, not a fraction), or nothing for a rule that has none
export function fieldOf(rule: RuleSpec): Field | undefined {
  switch (rule.type) {
    case "budget":
      return { value: rule.amount, unit: "USDC" }
    case "min-liquidity":
      return { value: rule.amount, unit: "$" }
    case "max-weight":
    case "stop-loss":
    case "take-profit":
    case "portfolio-stop":
      return { value: Math.round(rule.limit * 10_000) / 100, unit: "%" }
    default:
      return undefined
  }
}

/// A rule of this kind with this number, as the person reads it. Nothing when the number can't be a rule's (zero, or past what it can be).
export function ruleWith(type: Kind, value?: number): RuleSpec | undefined {
  if (type === "approval") return { type }
  if (value === undefined || !Number.isFinite(value) || value <= 0) return undefined
  if (type === "budget" || type === "min-liquidity") return { type, amount: value }
  if (type === "take-profit") return value > 1000 ? undefined : { type, limit: value / 100 }
  if (type === "max-weight" || type === "stop-loss" || type === "portfolio-stop") return value > 100 ? undefined : { type, limit: value / 100 }
  return undefined
}

/// The rules with this one added, or put in the place of the one of its kind
export function withRule(rules: RuleSpec[], rule: RuleSpec): RuleSpec[] {
  const at = rules.findIndex(({ type }) => type === rule.type)
  if (at === -1) return [...rules, rule]
  return rules.map((existing, i) => (i === at ? { ...rule, ...(existing.type === "portfolio-stop" && rule.type === "portfolio-stop" && existing.pause ? { pause: existing.pause } : {}) } : existing))
}

export const withoutRule = (rules: RuleSpec[], type: Kind) => rules.filter((rule) => rule.type !== type)
