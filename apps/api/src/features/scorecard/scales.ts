// How a figure becomes marks out of 100. Each scale runs from what the lowest tenth of the stocks offered here showed to what the highest
// tenth did (99 of them, measured 14 December 2026), so a mark says where a company stands among stocks like these, and it doesn't move with
// whichever others are being looked at. Fixed, and written here, so the same figures always give the same marks, in a test as in the app.

export const PARTS = [
  "price",
  "business",
  "value",
  "insiders",
  "news",
] as const;

export type Part = (typeof PARTS)[number];

// The parts that can be worked out for any past day, and so tested. Who bought and what was reported aren't kept far enough back.
export const TESTABLE_PARTS = ["price", "business", "value"] as const;

export type TestablePart = (typeof TESTABLE_PARTS)[number];

type Scale = { part: TestablePart; none: number; full: number };

export const SCALES = {
  // Return over 12 months, leaving out the latest
  momentum: { part: "price", none: -0.45, full: 0.5 },
  // Distance above or below the 200-day average
  trend: { part: "price", none: -0.45, full: 0.12 },
  // Yearly swing: the calmer, the more marks
  volatility: { part: "price", none: 1, full: 0.3 },
  // A year's gross profit for each dollar of assets
  quality: { part: "business", none: 0.05, full: 0.65 },
  salesGrowth: { part: "business", none: -0.05, full: 0.8 },
  earningsGrowth: { part: "business", none: -1, full: 1.5 },
  // The part of its assets it owes: the less, the more marks
  owed: { part: "business", none: 0.95, full: 0.2 },
  // A year's earnings for each dollar of the company's price
  earningsYield: { part: "value", none: -0.15, full: 0.09 },
} as const satisfies Record<string, Scale>;

export type Measure = keyof typeof SCALES;

export const MEASURES = Object.keys(SCALES) as Measure[];

export function markOf(measure: Measure, figure: number) {
  const { none, full } = SCALES[measure];
  const mark = ((figure - none) / (full - none)) * 100;
  return Math.max(0, Math.min(100, mark));
}
