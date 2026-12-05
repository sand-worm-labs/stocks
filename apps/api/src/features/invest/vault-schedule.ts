import type { TradingDays } from "@/features/strategies/rules/trading-days";

// The `schedule` rule as the vault keeps it (TradingCalendar.Schedule in apps/contracts)
const PERIOD_ID = { day: 1, week: 2, month: 3, quarter: 4, year: 5 };
const DAY_MS = 86_400_000;

export const NO_SCHEDULE = {
  every: 0,
  interval: 0,
  weekdays: 0,
  day: 0,
  month: 0,
  from: 0,
};

export function toOnchainSchedule(rule: TradingDays) {
  // Bit 0 is Monday
  const weekdays = (rule.weekdays ?? []).reduce(
    (bits, weekday) => bits | (1 << (weekday - 1)),
    0
  );
  const isByDate = ["month", "quarter", "year"].includes(rule.every);
  const from = rule.from ? Date.parse(`${rule.from}T00:00:00Z`) / DAY_MS : 0;
  return {
    every: PERIOD_ID[rule.every],
    interval: rule.interval ?? 1,
    weekdays: rule.every === "week" ? weekdays : 0,
    day: isByDate ? (rule.day ?? 1) : 0,
    month: rule.every === "year" ? (rule.month ?? 1) : 0,
    from,
  };
}
