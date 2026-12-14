import { z } from "zod";

// What a person can choose about a backtest, apart from the rules it tests. Only what is here can be promised: a setting with no field
// is one the test can't change.

// Shorter than this says almost nothing about a plan, and longer is more than Yahoo is asked for
export const MIN_PERIOD_DAYS = 90;
export const MAX_PERIOD_DAYS = 3650;
export const STANDARD_PERIOD_DAYS = 1095;

// The trading days between one rebalance and the next that can be picked are a week, a month, a quarter and a year of them
export const STANDARD_REBALANCE_DAYS = 21;

// More than this on top of the swap fee is no market anyone would trade in
export const MAX_SLIPPAGE = 0.02;

const DAY_MS = 24 * 60 * 60 * 1000;

// A test has to end where there are still enough prices before it
const earliestEnd = () => {
  const years = MAX_PERIOD_DAYS - MIN_PERIOD_DAYS;
  return new Date(Date.now() - years * DAY_MS).toISOString().slice(0, 10);
};

const isWithinPrices = (date: string) =>
  date >= earliestEnd() && date <= new Date().toISOString().slice(0, 10);

// Whatever is left out is the standard, and the report says nobody chose it. Strict, so a setting with no field is refused rather than
// quietly dropped.
export const testSettingsSchema = z
  .object({
    // Calendar days back from the last day tested
    periodDays: z
      .number()
      .int()
      .min(MIN_PERIOD_DAYS)
      .max(MAX_PERIOD_DAYS)
      .optional(),
    // The last day tested. Left out, it is the latest price.
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(isWithinPrices, "The test can end on a day in the last 10 years")
      .optional(),
    rebalanceDays: z
      .union([z.literal(5), z.literal(21), z.literal(63), z.literal(252)])
      .optional(),
    // The allowance on top of the swap fee for the price moving as a trade is made, as a fraction
    slippage: z.number().min(0).max(MAX_SLIPPAGE).optional(),
    // Keep the latest part of the period out of the test, to choose by the rest and look at it afterwards
    holdBack: z.boolean().optional(),
  })
  .strict();

export type TestSettings = z.infer<typeof testSettingsSchema>;

/// A period in the words it is said in: "3 years", "90 days"
export function describePeriod(days: number) {
  const years = days / 365;
  if (!Number.isInteger(years)) return `${days} days`;
  return years === 1 ? "1 year" : `${years} years`;
}
