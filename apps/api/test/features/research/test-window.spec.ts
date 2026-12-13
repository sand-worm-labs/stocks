import {
  cutToPeriod,
  lookbackOf,
  yearsToFetch,
} from "@/features/research/test-window";
import type { RuleSpec } from "@/features/strategies/rules/spec";

const days = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10)
  );
const prices = (count: number) => ({
  dates: days(count),
  closes: { NVDA: Array.from({ length: count }, (_, i) => i) },
});

const average = { kind: "sma", days: 200 } as const;
const rules: RuleSpec[] = [
  { type: "min-hold", days: 500 },
  {
    type: "buy-when",
    condition: {
      all: [
        {
          left: { symbol: "NVDAc", indicator: { kind: "price" } },
          op: ">",
          right: { symbol: "NVDAc", indicator: average },
        },
      ],
    },
  },
];

describe("how far back the rules read", () => {
  it("is the longest any of them looks, a minimum hold aside", () => {
    expect(lookbackOf(rules)).toBe(200);
    expect(lookbackOf([])).toBe(0);
  });

  it("asks for enough years to cover the period and that", () => {
    expect(yearsToFetch(90, 0)).toBe(1);
    expect(yearsToFetch(1095, 0)).toBe(3);
    expect(yearsToFetch(1095, 200)).toBe(4);
    expect(yearsToFetch(3650, 1000)).toBe(10);
  });
});

describe("the days a test runs on", () => {
  it("are the last of the period, with what the rules read kept before them", () => {
    const window = cutToPeriod(prices(400), 90, 200);
    expect(window.dates).toHaveLength(91);
    expect(window.closes.NVDA?.[0]).toBe(309);
    expect(window.before.NVDA).toHaveLength(200);
    expect(window.before.NVDA?.at(-1)).toBe(308);
    expect(window.warmUpDays).toBe(200);
    expect(window.isShortOfPeriod).toBe(false);
  });

  it("say when prices don't reach as far back as was asked", () => {
    const window = cutToPeriod(prices(100), 365, 50);
    expect(window.dates).toHaveLength(100);
    expect(window.warmUpDays).toBe(0);
    expect(window.isShortOfPeriod).toBe(true);
  });
});
