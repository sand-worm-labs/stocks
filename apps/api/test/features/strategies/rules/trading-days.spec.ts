import { findOffScheduleReason } from "@/features/strategies/rules/off-schedule";
import {
  describeRule,
  toRule,
  ruleSchema,
  toSpec,
} from "@/features/strategies/rules/spec";
import {
  describeDays,
  isTradingDay,
  nextTradingDay,
  type TradingDays,
  getToday,
} from "@/features/strategies/rules/trading-days";

const rule = (set: Omit<TradingDays, "type">): TradingDays => ({
  type: "schedule",
  ...set,
});
const mondays = rule({ every: "week", weekdays: [1] });

describe("which days a strategy may buy", () => {
  it("takes every Monday and no other day", () => {
    expect(isTradingDay(mondays, "2026-12-07")).toBe(true);
    expect(isTradingDay(mondays, "2026-12-08")).toBe(false);
    expect(nextTradingDay(mondays, "2026-12-08")).toBe("2026-12-14");
  });

  it("counts every second week from the date given, not before it", () => {
    const fortnight = rule({
      every: "week",
      weekdays: [1],
      interval: 2,
      from: "2026-12-07",
    });
    expect(isTradingDay(fortnight, "2026-12-07")).toBe(true);
    expect(isTradingDay(fortnight, "2026-12-14")).toBe(false);
    expect(isTradingDay(fortnight, "2026-12-21")).toBe(true);
    expect(nextTradingDay(fortnight, "2026-11-01")).toBe("2026-12-07");
  });

  it("takes the last day of a month that is too short for the day asked", () => {
    const end = rule({ every: "month", day: 31 });
    expect(isTradingDay(end, "2027-02-28")).toBe(true);
    expect(isTradingDay(end, "2028-02-28")).toBe(false);
    expect(isTradingDay(end, "2028-02-29")).toBe(true);
    expect(nextTradingDay(end, "2026-12-01")).toBe("2026-12-31");
  });

  it("takes the day in January, April, July and October for a quarter", () => {
    const quarterly = rule({ every: "quarter", day: 5 });
    expect(nextTradingDay(quarterly, "2026-12-03")).toBe("2027-01-05");
    expect(isTradingDay(quarterly, "2027-02-05")).toBe(false);
    expect(isTradingDay(quarterly, "2027-04-05")).toBe(true);
  });

  it("takes one date a year", () => {
    const yearly = rule({ every: "year", month: 3, day: 15 });
    expect(nextTradingDay(yearly, "2026-12-03")).toBe("2027-03-15");
    expect(isTradingDay(yearly, "2027-04-15")).toBe(false);
  });

  it("goes by the date in New York", () => {
    expect(getToday(new Date("2026-12-08T03:00:00Z"))).toBe("2026-12-07");
  });

  it("says the rule in words", () => {
    expect(describeDays(mondays)).toBe("every Monday");
    expect(
      describeDays(rule({ every: "week", weekdays: [5, 1, 2, 3, 4] }))
    ).toBe("every weekday");
    expect(describeDays(rule({ every: "month", day: 1 }))).toBe(
      "on the 1st of every month"
    );
    expect(describeDays(rule({ every: "year", month: 3, day: 15 }))).toBe(
      "every year on 15 March"
    );
    expect(describeRule(mondays)).toBe("Buy every Monday");
  });

  it("refuses a rule that is missing what its period needs, and keeps a whole one as it is", () => {
    expect(
      ruleSchema.safeParse({ type: "schedule", every: "week" }).success
    ).toBe(false);
    expect(
      ruleSchema.safeParse({ type: "schedule", every: "month" }).success
    ).toBe(false);
    expect(
      ruleSchema.safeParse({ type: "schedule", every: "year", day: 1 }).success
    ).toBe(false);
    expect(
      ruleSchema.safeParse({ type: "schedule", every: "day", interval: 3 })
        .success
    ).toBe(false);
    expect(ruleSchema.safeParse(mondays).success).toBe(true);
    expect(toSpec(toRule(mondays, 1))).toEqual(mondays);
  });

  it("says why buying waits, and nothing on a trading day or with no such rule", () => {
    expect(
      findOffScheduleReason([mondays], new Date("2026-12-08T15:00:00Z"))
    ).toBe(
      "This strategy only buys every Monday (New York time). The next day it can is Mon 14 Dec."
    );
    expect(
      findOffScheduleReason([mondays], new Date("2026-12-07T15:00:00Z"))
    ).toBeUndefined();
    expect(
      findOffScheduleReason([], new Date("2026-12-08T15:00:00Z"))
    ).toBeUndefined();
  });
});
