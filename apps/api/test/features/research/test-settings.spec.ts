import { testSettingsSchema } from "@/features/research/test-settings";

const takes = (settings: object) =>
  testSettingsSchema.safeParse(settings).success;

describe("the settings a test takes", () => {
  it("are all optional", () => {
    expect(takes({})).toBe(true);
    expect(
      takes({
        periodDays: 90,
        rebalanceDays: 252,
        slippage: 0,
        endDate: "2026-01-02",
      })
    ).toBe(true);
  });

  it("refuses what the engine can't do, rather than dropping it", () => {
    expect(takes({ split: "momentum" })).toBe(false);
    expect(takes({ rebalanceDays: 1 })).toBe(false);
    expect(takes({ slippage: 0.5 })).toBe(false);
    expect(takes({ periodDays: 30 })).toBe(false);
    expect(takes({ endDate: "2999-01-01" })).toBe(false);
    expect(takes({ endDate: "1990-01-01" })).toBe(false);
  });
});
