import {
  MAX_PERIOD_DAYS,
  MIN_PERIOD_DAYS,
  type TestSettings,
} from "@/features/research/test-settings";

// The period an idea asks to be tested on: "the last 90 days", "past 6 months", "backtest it over 2 years". How long they mean to hold
// ("over 3+ years") is their horizon, not this, so only the words for looking back count.

const DAYS_IN = { day: 1, week: 7, month: 365 / 12, year: 365 } as const;
type Unit = keyof typeof DAYS_IN;

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  nine: 9,
  ten: 10,
  twelve: 12,
};

const COUNT = String.raw`(\d{1,4}|${Object.keys(NUMBER_WORDS).join("|")})`;
const UNIT = String.raw`(day|week|month|year)s?`;
// "last 90 days", "past six months", or a count after the word for testing: "backtest over 2 years"
const LOOKING_BACK = new RegExp(
  String.raw`\b(?:(?:last|past|previous)\s+${COUNT}|(?:back)?test\w*\s+(?:it\s+)?(?:on|over|for)\s+(?:the\s+)?(?:last\s+|past\s+)?${COUNT})\s+${UNIT}\b`,
  "i"
);
// "test it on the last year": one, with no count
const ONE_BACK = /\b(?:back)?test\w*\D{0,25}?\b(?:last|past)\s+(month|year)\b/i;

const toCount = (said: string) =>
  NUMBER_WORDS[said.toLowerCase()] ?? Number(said);

const clamp = (days: number) =>
  Math.min(MAX_PERIOD_DAYS, Math.max(MIN_PERIOD_DAYS, Math.round(days)));

/// The calendar days the idea asks the backtest to cover, kept within what a test can do, or nothing when it doesn't say
export function readBacktestPeriod(idea: string): number | undefined {
  const counted = LOOKING_BACK.exec(idea);
  if (counted) {
    const said = counted[1] ?? counted[2] ?? "";
    const unit = counted[3]!.toLowerCase() as Unit;
    return clamp(toCount(said) * DAYS_IN[unit]);
  }
  const single = ONE_BACK.exec(idea);
  if (!single) return undefined;
  return clamp(DAYS_IN[single[1]!.toLowerCase() as Unit]);
}

/// What a first backtest runs with: what was chosen, with the idea's own period when no period was chosen
export function withIdeaPeriod(
  idea: string,
  settings?: TestSettings
): TestSettings | undefined {
  if (settings?.periodDays) return settings;
  const periodDays = readBacktestPeriod(idea);
  return periodDays ? { ...settings, periodDays } : settings;
}
