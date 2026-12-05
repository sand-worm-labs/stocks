import type { RuleSpec } from "@/features/strategies/rules/spec";
import {
  describeDays,
  readScheduleStanding,
  type TradingDays,
} from "@/features/strategies/rules/trading-days";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// Why a strategy's rules don't let it buy today, in words for the person, or nothing when they do. Only buying waits: a sale is the person
// getting out, which a rule about when to buy has no say in.
export function findOffScheduleReason(rules: RuleSpec[], now: Date) {
  const rule = rules.find(
    (one): one is TradingDays => one.type === RULE_TYPE.schedule
  );
  if (!rule) return undefined;

  const standing = readScheduleStanding(rule, now);
  if (standing.isToday) return undefined;

  const next = standing.next ? ` The next day it can is ${standing.next}.` : "";
  return `This strategy only buys ${describeDays(rule)} (New York time).${next}`;
}
