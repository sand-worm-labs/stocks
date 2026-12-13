import { z } from "zod";

// What a person can choose about a backtest, apart from the rules it tests. Only what is here can be promised: a setting with no field
// is one the test can't change.

// Shorter than this says almost nothing about a plan, and longer is more than Yahoo is asked for
export const MIN_PERIOD_DAYS = 90;
export const MAX_PERIOD_DAYS = 3650;
export const STANDARD_PERIOD_DAYS = 1095;

// Calendar days back from the latest price. Left out, the standard period is tested and the report says nobody chose it.
export const testSettingsSchema = z.object({
  periodDays: z
    .number()
    .int()
    .min(MIN_PERIOD_DAYS)
    .max(MAX_PERIOD_DAYS)
    .optional(),
});

export type TestSettings = z.infer<typeof testSettingsSchema>;

/// A period in the words it is said in: "3 years", "90 days"
export function describePeriod(days: number) {
  const years = days / 365;
  if (!Number.isInteger(years)) return `${days} days`;
  return years === 1 ? "1 year" : `${years} years`;
}
