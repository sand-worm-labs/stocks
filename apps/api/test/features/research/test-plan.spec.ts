import { buildTestPlan } from "@/features/research/test-plan";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

const DAYS = 10;
const dates = Array.from({ length: DAYS }, (_, i) =>
  new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
);
// Both rise to a high and then halve
const halving = [10, 12, 20, 18, 15, 12, 10, 10, 11, 12];
const getPrices = async () => ({
  dates,
  closes: { NVDA: halving, TSLA: halving },
});

const record = (changes: Partial<StrategyRecord> = {}) =>
  ({
    status: "draft",
    stage: "rules",
    rules: [],
    strategy: {
      root: {
        type: "group",
        weighting: "equal",
        children: [
          { node: { type: "asset", symbol: "NVDAc" } },
          { node: { type: "asset", symbol: "TSLAc" } },
        ],
      },
    },
    ...changes,
  }) as unknown as StrategyRecord;

describe("what a backtest would run with", () => {
  it("gives the reason for a loss limit from how far the stocks have fallen, and suggests no figure", async () => {
    const plan = await buildTestPlan(record(), getPrices);

    expect(plan.why.lossLimit).toContain("fell 50% at their worst");
    expect(plan.limits.lossLimit).toBeUndefined();
    expect(plan.why.maxWeight).toContain("50% each");
    expect(plan.mode).toBe("first");
  });

  it("still says what it can when prices can't be had", async () => {
    const plan = await buildTestPlan(record(), async () => {
      throw new Error("Yahoo is down");
    });
    expect(plan.why.lossLimit).toMatch(/^Optional\. With none/);
  });

  it("starts from what was chosen last time and from the rules", async () => {
    const plan = await buildTestPlan(
      record({
        stage: "ready",
        rules: [
          { type: "portfolio-stop", limit: 0.2, pause: 10 },
          { type: "schedule", every: "month", day: 1 },
        ],
        research: {
          startedAt: "2026-01-01T00:00:00.000Z",
          settings: { periodDays: 90 },
        },
      }),
      getPrices
    );

    expect(plan).toMatchObject({
      mode: "again",
      settings: { periodDays: 90 },
      limits: { lossLimit: 0.2, pauseDays: 10 },
      hasSchedule: true,
    });
  });

  it("has nothing to run while one is running or once it trades", async () => {
    const running = await buildTestPlan(
      record({ stage: "researching" }),
      getPrices
    );
    const live = await buildTestPlan(record({ status: "live" }), getPrices);
    expect([running.mode, live.mode]).toEqual([undefined, undefined]);
  });
});
