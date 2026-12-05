import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// When a strategy may buy, as a rule: every Monday, the 1st of each month, 15 March every year. Days are New York dates, since these are
// US stocks; market holidays are not known about. The web app holds the same copy of this file (`apps/web/src/lib/rules/trading-days.ts`).

export type Period = "day" | "week" | "month" | "quarter" | "year";

export type TradingDays = {
  type: typeof RULE_TYPE.schedule;
  every: Period;
  // Every second week, every third month and so on, counted from `from`
  interval?: number;
  // For a week: 1 is Monday, 7 is Sunday
  weekdays?: number[];
  // For a month, a quarter or a year. A day past the end of a month means its last day.
  day?: number;
  // For a year: 1 is January
  month?: number;
  // The first date the rule counts from, as 2026-12-07
  from?: string;
};

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const TIME_ZONE = "America/New_York";
const DAY_MS = 86_400_000;

export const getToday = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDayText = (date: Date) => date.toISOString().slice(0, 10);
const getWeekday = (date: Date) => ((date.getUTCDay() + 6) % 7) + 1;
const getLastDay = (date: Date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)
  ).getUTCDate();

// Which day, week, month, quarter or year a date falls in, counted on one line, so "every second one" can be told
function getPeriodNumber(every: Period, date: Date) {
  const days = Math.floor(date.getTime() / DAY_MS);
  const months = date.getUTCFullYear() * 12 + date.getUTCMonth();
  if (every === "day") return days;
  // 1 January 1970 was a Thursday; three days on makes each week start on a Monday
  if (every === "week") return Math.floor((days + 3) / 7);
  if (every === "month") return months;
  if (every === "quarter") return Math.floor(months / 3);
  return date.getUTCFullYear();
}

export function isTradingDay(rule: TradingDays, day: string) {
  if (rule.from && day < rule.from) return false;
  const date = toDate(day);
  const interval = rule.interval ?? 1;
  if (interval > 1 && rule.from) {
    const apart =
      getPeriodNumber(rule.every, date) -
      getPeriodNumber(rule.every, toDate(rule.from));
    if (apart % interval !== 0) return false;
  }

  if (rule.every === "day") return true;
  if (rule.every === "week")
    return rule.weekdays?.includes(getWeekday(date)) ?? false;

  const isTheDay =
    date.getUTCDate() === Math.min(rule.day ?? 1, getLastDay(date));
  if (rule.every === "month") return isTheDay;
  if (rule.every === "quarter") return isTheDay && date.getUTCMonth() % 3 === 0;
  return isTheDay && date.getUTCMonth() === (rule.month ?? 1) - 1;
}

// The first trading day on or after `day`
export function nextTradingDay(rule: TradingDays, day: string) {
  const start = rule.from && rule.from > day ? rule.from : day;
  const first = toDate(start).getTime();
  // Far enough for the longest gap a rule can have: 52 years
  for (let i = 0; i <= 53 * 366; i++) {
    const candidate = toDayText(new Date(first + i * DAY_MS));
    if (isTradingDay(rule, candidate)) return candidate;
  }
  return undefined;
}

const joinNames = (names: string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function toOrdinal(day: number) {
  const tail =
    day % 100 > 10 && day % 100 < 14
      ? "th"
      : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${tail}`;
}

// The rule in words that follow "Trade": "every Monday", "on the 1st of every month"
export function describeDays(rule: TradingDays) {
  const interval = rule.interval ?? 1;
  const day = rule.day ?? 1;
  const onDay = day >= 31 ? "the last day" : `the ${toOrdinal(day)}`;

  if (rule.every === "day")
    return interval > 1 ? `every ${interval} days` : "every day";
  if (rule.every === "week") {
    const chosen = [...(rule.weekdays ?? [])].sort(
      (first, second) => first - second
    );
    const isWeekdays = chosen.join() === "1,2,3,4,5";
    const names = joinNames(chosen.map(one => WEEKDAYS[one - 1] ?? ""));
    if (interval > 1)
      return `every ${interval} weeks on ${isWeekdays ? "weekdays" : names}`;
    return `every ${isWeekdays ? "weekday" : names}`;
  }
  if (rule.every === "month") {
    return interval > 1
      ? `every ${interval} months on ${onDay}`
      : `on ${onDay} of every month`;
  }
  if (rule.every === "quarter") {
    const words = `on ${onDay} of January, April, July and October`;
    return interval > 1 ? `every ${interval} quarters ${words}` : words;
  }
  const date = `${Math.min(day, 31)} ${MONTHS[(rule.month ?? 1) - 1]}`;
  return interval > 1
    ? `every ${interval} years on ${date}`
    : `every year on ${date}`;
}

// A date as a person reads it: "Mon 7 Dec", with the year when it isn't this one
export function formatDay(day: string, today: string) {
  const date = toDate(day);
  const weekday = WEEKDAYS[getWeekday(date) - 1]?.slice(0, 3);
  const month = MONTHS[date.getUTCMonth()]?.slice(0, 3);
  const year =
    day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`;
  return `${weekday} ${date.getUTCDate()} ${month}${year}`;
}

// Where the rule stands now: whether today is a trading day, and if not, when the next one is
export function readScheduleStanding(rule: TradingDays, now: Date) {
  const today = getToday(now);
  if (isTradingDay(rule, today)) return { isToday: true as const };
  const next = nextTradingDay(rule, today);
  return { isToday: false as const, next: next && formatDay(next, today) };
}
