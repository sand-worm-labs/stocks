import { isDeepStrictEqual } from "node:util";

import { conditionSchema } from "./condition";
import type { RuleInput } from "./design-events";
import { RULE_TYPE } from "./rules.constants";

// What a rule the model writes has to have, and what of it is passed on

type Field = Exclude<keyof RuleInput, "type">;

// A schedule's fields depend on how often it buys, so it is checked on its own
const FIELDS: Record<RuleInput["type"], Field[]> = {
  [RULE_TYPE.budget]: ["amount"],
  [RULE_TYPE.maxWeight]: ["limit"],
  [RULE_TYPE.minLiquidity]: ["amount"],
  [RULE_TYPE.approval]: [],
  [RULE_TYPE.stopLoss]: ["limit"],
  [RULE_TYPE.takeProfit]: ["limit"],
  [RULE_TYPE.portfolioStop]: ["limit"],
  [RULE_TYPE.condition]: ["mode", "condition"],
  [RULE_TYPE.schedule]: [],
  [RULE_TYPE.maxPerBuy]: ["amount"],
  [RULE_TYPE.maxInvested]: ["amount"],
  [RULE_TYPE.limitBuy]: ["symbol", "price"],
  [RULE_TYPE.buyDip]: ["fall", "days"],
  [RULE_TYPE.buyWhen]: ["condition"],
  [RULE_TYPE.trailingStop]: ["limit"],
  [RULE_TYPE.limitSell]: ["symbol", "price"],
  [RULE_TYPE.minHold]: ["days"],
  [RULE_TYPE.sellBy]: ["date"],
  [RULE_TYPE.sellWhen]: ["condition"],
  [RULE_TYPE.sellOnFall]: ["fall", "days"],
  [RULE_TYPE.split]: ["by"],
  [RULE_TYPE.pickTop]: ["by", "count"],
};

// What a type uses when it is there, and does without when it isn't
const OPTIONAL: Partial<Record<RuleInput["type"], Field[]>> = {
  [RULE_TYPE.sellOnFall]: ["share"],
  [RULE_TYPE.pickTop]: ["weights"],
};

// What a schedule is missing for how often it says it buys
const SCHEDULE_NEEDS: Record<
  NonNullable<RuleInput["every"]>,
  (rule: RuleInput) => string | undefined
> = {
  day: () => undefined,
  week: ({ weekdays }) =>
    weekdays?.length
      ? undefined
      : "A weekly schedule needs weekdays, as numbers: 1 is Monday.",
  month: ({ day }) =>
    day ? undefined : "A month schedule needs a day of the month.",
  quarter: ({ day }) =>
    day ? undefined : "A quarter schedule needs a day of the month.",
  year: ({ day, month }) =>
    day && month ? undefined : "A yearly schedule needs a month and a day.",
};

function findScheduleProblem(rule: RuleInput) {
  const { every, interval, from } = rule;
  if (!every)
    return "A schedule rule needs every: day, week, month, quarter or year.";
  const missing = SCHEDULE_NEEDS[every](rule);
  if (missing) return missing;
  if ((interval ?? 1) > 1 && !from) {
    return "A schedule with interval over 1 needs from: the date to count from.";
  }
  return undefined;
}

// A fraction written as a percent. Every one is at most 100%, except a take profit, which can be a rise of several times.
function findFractionProblem({ type, limit, fall, share }: RuleInput) {
  const most = type === RULE_TYPE.takeProfit ? 10 : 1;
  const isOver = [limit, fall, share].some(
    fraction => fraction !== undefined && fraction > most
  );
  if (!isOver) return undefined;
  return `A ${type} is a fraction: 0.2 is 20%, and it can't be over ${most}.`;
}

// A limit price is about one stock, and conditions and falls can say different things, so those may come more than once. The API keeps
// rules the same way (its design/design-steps.ts).
function isRepeatedRule(kept: RuleInput, added: RuleInput) {
  if (kept.type !== added.type) return false;
  if (added.symbol)
    return kept.symbol?.toLowerCase() === added.symbol.toLowerCase();
  if (added.condition || added.type === RULE_TYPE.sellOnFall)
    return isDeepStrictEqual(kept, added);
  return true;
}

// A split is by how much the stocks swing; the other ways of ranking them are for picking
function findSplitProblem({ type, by }: RuleInput) {
  if (type !== RULE_TYPE.split || by === "volatility") return undefined;
  return "A split rule is by volatility only.";
}

/** What is wrong with a rule as written, said so the model can fix it, or nothing when it is right */
export function findRuleProblem(rule: RuleInput, taken: RuleInput[]) {
  const { type } = rule;
  if (taken.some(kept => isRepeatedRule(kept, rule))) {
    return `There is already that ${type} rule.`;
  }
  if (type === RULE_TYPE.schedule) return findScheduleProblem(rule);

  const missing = FIELDS[type].filter(field => rule[field] === undefined);
  if (missing.length) return `A ${type} rule needs ${missing.join(" and ")}.`;
  if (rule.condition && !conditionSchema.safeParse(rule.condition).success) {
    return "That condition isn't in the shape the condition field describes.";
  }
  return findSplitProblem(rule) ?? findFractionProblem(rule);
}

function cleanSchedule({
  type,
  every,
  interval,
  weekdays,
  day,
  month,
  from,
}: RuleInput): RuleInput {
  const isCounted = (interval ?? 1) > 1;
  const isByDate = every === "month" || every === "quarter" || every === "year";
  return {
    type,
    every,
    ...(isCounted ? { interval, from } : {}),
    ...(every === "week" ? { weekdays } : {}),
    ...(isByDate ? { day } : {}),
    ...(every === "year" ? { month } : {}),
  };
}

/** Only what the type uses, so a stray amount on a limit rule never reaches the API */
export function cleanRule(rule: RuleInput): RuleInput {
  if (rule.type === RULE_TYPE.schedule) return cleanSchedule(rule);
  const optional = OPTIONAL[rule.type] ?? [];
  const given = optional.filter(field => rule[field] !== undefined);
  const fields = [...FIELDS[rule.type], ...given];
  const used = fields.map(field => [field, rule[field]] as const);
  return { type: rule.type, ...Object.fromEntries(used) };
}
