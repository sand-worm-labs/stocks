import { isDeepStrictEqual } from "node:util";

import { listSymbols } from "@/features/strategies/language/evaluate";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { Condition } from "@/features/strategies/types/strategy.types";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { RULE_TYPE } from "./rules.constants";

// A date that is written like one and is on the calendar: 31 February is not
function isRealDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().startsWith(date);
}

const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function listComparisons(condition: Condition): Condition[] {
  if ("all" in condition) return condition.all.flatMap(listComparisons);
  if ("any" in condition) return condition.any.flatMap(listComparisons);
  return [condition];
}

const listSides = (condition: Condition) =>
  listComparisons(condition).flatMap(each =>
    "left" in each ? [each.left, each.right] : []
  );

function listRuleSymbols(rule: RuleSpec) {
  if ("symbol" in rule) return [rule.symbol];
  if (!("condition" in rule)) return [];
  return listSides(rule.condition).flatMap(side =>
    "symbol" in side ? [side.symbol] : []
  );
}

function findDateProblem(rule: RuleSpec, today: string) {
  if (rule.type === RULE_TYPE.sellBy) {
    if (!isRealDate(rule.date)) return `${rule.date} is not a date`;
    if (rule.date < today)
      return `${rule.date} has passed: today is ${today}, so pick a later date`;
  }
  if (rule.type !== RULE_TYPE.schedule) return undefined;
  if (rule.from && !isRealDate(rule.from)) return `${rule.from} is not a date`;
  const longest = rule.month ? DAYS_IN[rule.month - 1] : undefined;
  if (rule.every === "year" && longest && (rule.day ?? 0) > longest)
    return "That month has no such day";
  return undefined;
}

// A condition that compares a thing with itself can never mean anything
function isAboutNothing(rule: RuleSpec) {
  if (!("condition" in rule)) return false;
  return listComparisons(rule.condition).some(
    each => "left" in each && isDeepStrictEqual(each.left, each.right)
  );
}

// Holding all of them is holding no ranking
function findCountProblem(rule: RuleSpec, held: string[]) {
  if (rule.type !== RULE_TYPE.pickTop || !held.length) return undefined;
  if (rule.count < held.length) return undefined;
  return `It has ${held.length} stocks, so holding the best ${rule.count} would hold them all. Pick fewer`;
}

function findStockProblem(rule: RuleSpec, held: string[]) {
  // A strategy that has no stocks yet can't be checked against them
  if (!held.length) return undefined;
  const strangers = listRuleSymbols(rule).filter(
    symbol => !held.includes(symbol)
  );
  if (!strangers.length) return undefined;
  return `${strangers.join(", ")} isn't one of its stocks (${held.join(", ")})`;
}

/// Why a rule being set can't mean what it says, or nothing when it can. Only rules not already there are asked, so one kept from before, such
/// as a sell date that has since passed, never stops the others being changed.
export function findRulesProblem(
  rules: RuleSpec[],
  record: StrategyRecord,
  today: string
) {
  const added = rules.filter(
    rule => !record.rules.some(kept => isDeepStrictEqual(kept, rule))
  );
  const held = listSymbols(record.strategy.root);
  for (const rule of added) {
    if (isAboutNothing(rule))
      return "That condition compares something with itself, so it says nothing";
    const problem =
      findDateProblem(rule, today) ??
      findCountProblem(rule, held) ??
      findStockProblem(rule, held);
    if (problem) return problem;
  }
  return undefined;
}
