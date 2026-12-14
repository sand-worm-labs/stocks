import { describe, expect, it } from "vitest";

import {
  findProblem,
  listRuleChanges,
  startingChoices,
} from "@/lib/backtest/choices";
import type { TestPlan } from "@/types/backtest-plan";

const plan = (changes: Partial<TestPlan> = {}): TestPlan => ({
  mode: "first",
  settings: {},
  standard: {
    periodDays: 1095,
    rebalanceDays: 21,
    slippage: 0.001,
    pauseDays: 63,
  },
  swapFee: 0.003,
  limits: {},
  hasSchedule: false,
  why: {
    period: "",
    shortPeriod: "",
    lossLimit: "",
    maxWeight: "",
    rebalance: "",
    cost: "",
    pause: "",
    split: "",
    pick: "",
    holdBack: "",
  },
  stocks: ["NVDAc", "AMDc", "TSLAc", "AAPLc"],
  ...changes,
});

describe("the rules the card changes", () => {
  it("are none when nothing was touched", () => {
    const held = plan({ limits: { lossLimit: 0.2, maxWeight: 0.35 } });
    expect(listRuleChanges(held, startingChoices(held)).isChanged).toBe(false);
  });

  it("set a loss limit with its wait, and take out a cap that was cleared", () => {
    const held = plan({ limits: { maxWeight: 0.35 } });

    const changes = listRuleChanges(held, {
      settings: {},
      lossLimit: 0.15,
      pauseDays: 10,
    });

    expect(changes.set).toEqual([
      { type: "portfolio-stop", limit: 0.15, pause: 10 },
    ]);
    expect(changes.remove).toEqual(["max-weight"]);
  });

  it("set how the money is split and which stocks are held, and take them out again", () => {
    const set = listRuleChanges(plan(), {
      settings: {},
      split: "volatility",
      pick: { by: "momentum", count: 2 },
    });
    expect(set.set).toEqual([
      { type: "split", by: "volatility" },
      { type: "pick-top", by: "momentum", count: 2 },
    ]);

    const held = plan({
      limits: { split: "volatility", pick: { by: "trend", count: 2 } },
    });
    expect(listRuleChanges(held, startingChoices(held)).isChanged).toBe(false);
    expect(listRuleChanges(held, { settings: {} }).remove).toEqual([
      "split",
      "pick-top",
    ]);
  });

  it("ignore a wait with no loss limit to wait after", () => {
    const changes = listRuleChanges(plan(), { settings: {}, pauseDays: 10 });
    expect(changes.isChanged).toBe(false);
  });
});

describe("what the card opens with", () => {
  it("is what was chosen last time, without a rebalancing the rules now overrule", () => {
    const held = plan({
      settings: { periodDays: 90, rebalanceDays: 63 },
      hasSchedule: true,
    });
    expect(startingChoices(held).settings).toEqual({ periodDays: 90 });
  });

  it("says what stops it from running", () => {
    expect(findProblem({ settings: {} })).toBeUndefined();
    expect(findProblem({ settings: { periodDays: 30 } })).toMatch(/90/);
    expect(findProblem({ settings: { slippage: 0.5 } })).toMatch(/Slippage/);
    expect(findProblem({ settings: {}, lossLimit: 2 })).toMatch(/loss limit/);
  });
});
