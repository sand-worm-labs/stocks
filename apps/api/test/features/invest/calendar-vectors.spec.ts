import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { toOnchainSchedule } from "@/features/invest/vault-schedule";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import {
  isTradingDay,
  getToday,
  type TradingDays,
} from "@/features/strategies/rules/trading-days";

// The vault works the schedule out onchain (apps/contracts/src/vault/TradingCalendar.sol). Both are held to one set of answers, which
// the contract's tests read. WRITE_VECTORS=1 writes it again after the app's rule changes.
const FILE = join(
  __dirname,
  "../../../../contracts/test/vectors/trading-days.json"
);

const schedule = (rest: Omit<TradingDays, "type">): TradingDays => ({
  type: RULE_TYPE.schedule,
  ...rest,
});

const RULES = [
  schedule({ every: "day" }),
  schedule({ every: "day", interval: 3, from: "2026-12-07" }),
  schedule({ every: "day", from: "2027-03-14" }),
  schedule({ every: "week", weekdays: [1] }),
  schedule({ every: "week", weekdays: [1, 2, 3, 4, 5] }),
  schedule({ every: "week", weekdays: [7] }),
  schedule({ every: "week", weekdays: [5], interval: 2, from: "2026-12-09" }),
  schedule({ every: "month", day: 1 }),
  schedule({ every: "month", day: 31 }),
  schedule({ every: "month", day: 29, interval: 3, from: "2027-02-01" }),
  schedule({ every: "quarter", day: 15 }),
  schedule({ every: "quarter", day: 31, interval: 2, from: "2027-01-01" }),
  schedule({ every: "year", month: 3, day: 15 }),
  schedule({ every: "year", month: 2, day: 29 }),
  schedule({
    every: "year",
    month: 11,
    day: 1,
    interval: 2,
    from: "2027-05-05",
  }),
];

// The moments the two are most likely to differ at: around New York's midnight and its clock changes, and month and year ends
const AROUND = [
  "2026-12-07",
  "2026-12-11",
  "2026-12-31",
  "2027-01-01",
  "2027-02-28",
  "2027-03-14",
  "2027-03-15",
  "2027-03-29",
  "2027-04-01",
  "2027-11-01",
  "2027-11-07",
  "2028-02-29",
  "2028-03-31",
  "2029-03-11",
  "2031-11-02",
];
const HOURS = [0, 3, 4, 5, 6, 7, 12, 20, 23];

const moments = AROUND.flatMap(day =>
  HOURS.map(hour => Date.parse(`${day}T00:00:00Z`) / 1000 + hour * 3600 + 30)
);

function vectors() {
  const rows = RULES.flatMap((rule, i) => {
    // Every rule sees every third moment, and the whole run of one hour, so no rule's list is too long for the test to walk
    const seen = moments.filter((_, at) => at % 3 === i % 3);
    return seen.map(timestamp => ({ rule, timestamp }));
  });
  const onchain = rows.map(({ rule }) => toOnchainSchedule(rule));
  return {
    every: onchain.map(one => one.every),
    interval: onchain.map(one => one.interval),
    weekdays: onchain.map(one => one.weekdays),
    day: onchain.map(one => one.day),
    month: onchain.map(one => one.month),
    from: onchain.map(one => one.from),
    timestamp: rows.map(({ timestamp }) => timestamp),
    isTradingDay: rows.map(({ rule, timestamp }) =>
      isTradingDay(rule, getToday(new Date(timestamp * 1000)))
    ),
  };
}

describe("the schedule the vault and the app share", () => {
  it("still gives the answers the contract is tested against", () => {
    const answers = vectors();
    if (process.env.WRITE_VECTORS)
      writeFileSync(FILE, `${JSON.stringify(answers)}\n`);
    const kept: unknown = JSON.parse(readFileSync(FILE, "utf8"));
    expect(answers).toEqual(kept);
    // A set that is all one answer would prove nothing
    const yes = answers.isTradingDay.filter(Boolean).length;
    expect(yes).toBeGreaterThan(50);
    expect(yes).toBeLessThan(answers.isTradingDay.length - 50);
  });
});
