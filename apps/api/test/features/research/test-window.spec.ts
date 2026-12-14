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

  it("covers what a ranking or a split reads", () => {
    const pick = (by: "momentum" | "trend" | "volatility") =>
      lookbackOf([{ type: "pick-top", by, count: 1 }]);
    expect(pick("momentum")).toBe(252);
    expect(pick("trend")).toBe(199);
    expect(pick("volatility")).toBe(63);
    expect(lookbackOf([{ type: "split", by: "volatility" }])).toBe(63);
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

describe("a test that ends in the past", () => {
  it("has nothing after its end, and counts its period back from there", () => {
    const window = cutToPeriod(prices(400), 90, 20, "2025-07-19");
    expect(window.dates.at(-1)).toBe("2025-07-19");
    expect(window.closes.NVDA?.at(-1)).toBe(199);
    expect(window.dates).toHaveLength(91);
    expect(window.before.NVDA).toHaveLength(20);
  });

  it("asks for the years since its end as well", () => {
    const endDate = new Date(Date.now() - 730 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    expect(yearsToFetch(365, 0, endDate)).toBe(4);
  });
});
