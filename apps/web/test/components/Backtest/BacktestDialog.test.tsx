import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BacktestDialog } from "@/components/Backtest/BacktestDialog";
import {
  confirmRules,
  readTestPlan,
  rerunBacktest,
  setRule,
} from "@/lib/strategies/client";
import type { TestPlan } from "@/types/backtest-plan";

vi.mock("@/lib/playbook/client", () => ({
  readMeasures: vi.fn().mockResolvedValue({
    stocks: [
      {
        symbol: "NVDAc",
        momentum: 0.42,
        volatility: 0.5,
        warnings: [],
        goodNews: [],
        scorecard: { score: 64, parts: { price: 64 } },
        isFilingsChecked: true,
        isNewsChecked: true,
      },
    ],
    weights: { price: 1, business: 1, value: 1, insiders: 1, news: 0 },
    together: { average: 0.7, warning: "These stocks move together." },
    note: "",
  }),
}));

vi.mock("@/lib/strategies/client", () => ({
  readTestPlan: vi.fn(),
  confirmRules: vi.fn().mockResolvedValue({ stage: "researching" }),
  rerunBacktest: vi.fn().mockResolvedValue({ stage: "researching" }),
  setRule: vi.fn(),
  removeRule: vi.fn(),
  getErrorMessage: (error: unknown) => String(error),
}));

const plan: TestPlan = {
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
    period: "A longer test tells you more.",
    shortPeriod: "Too short to judge the plan.",
    lossLimit: "These stocks fell 34% at their worst.",
    maxWeight: "",
    rebalance: "",
    cost: "",
    pause: "",
    split: "Equal parts is hard to beat.",
    pick: "A ranking describes the past.",
    holdBack: "",
  },
  stocks: ["NVDAc", "AMDc", "TSLAc", "AAPLc"],
};

const open = async (changes: Partial<TestPlan> = {}) => {
  vi.mocked(readTestPlan).mockResolvedValue({ ...plan, ...changes });
  const onStarted = vi.fn();
  render(
    <BacktestDialog
      id="s1"
      isOpen
      onOpenChange={vi.fn()}
      onStarted={onStarted}
    />
  );
  await screen.findByRole("button", { name: "Run backtest" });
  return onStarted;
};
const press = (name: string, role = "button") =>
  fireEvent.click(screen.getByRole(role, { name }));

beforeEach(() => vi.clearAllMocks());

describe("the card before a backtest", () => {
  it("can be run as it is, with each reason said and nothing chosen for the person", async () => {
    const onStarted = await open();
    expect(
      screen.getByText("These stocks fell 34% at their worst.")
    ).toBeInTheDocument();
    expect(screen.getByText("none set")).toBeInTheDocument();

    press("Run backtest");

    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(confirmRules).toHaveBeenCalledWith("s1", {});
    expect(setRule).not.toHaveBeenCalled();
  });

  it("sends what they chose, and saves a loss limit as a rule first", async () => {
    await open();
    press("90 days", "radio");
    press("20%", "radio");
    expect(
      screen.getByText("Too short to judge the plan.")
    ).toBeInTheDocument();

    press("Run backtest");

    await waitFor(() =>
      expect(confirmRules).toHaveBeenCalledWith("s1", { periodDays: 90 })
    );
    expect(setRule).toHaveBeenCalledWith("s1", {
      type: "portfolio-stop",
      limit: 0.2,
      pause: undefined,
    });
  });

  it("sets the split and the ranking as rules, with how each stock has behaved beside it", async () => {
    await open();
    press("Less in what swings more", "radio");
    press("All settings");
    press("Best 12 months", "radio");

    expect(await screen.findByText("+42%")).toBeInTheDocument();
    expect(screen.getByText("These stocks move together.")).toBeInTheDocument();
    press("Run backtest");

    await waitFor(() => expect(confirmRules).toHaveBeenCalled());
    expect(setRule).toHaveBeenCalledWith("s1", {
      type: "split",
      by: "volatility",
    });
    expect(setRule).toHaveBeenCalledWith("s1", {
      type: "pick-top",
      by: "momentum",
      count: 3,
    });
  });

  it("ranks by the scorecard with what the person chose to count, among the parts a test can read", async () => {
    await open();
    press("All settings");
    press("Best score", "radio");
    const business = await screen.findByRole("radiogroup", {
      name: "How much Business counts",
      hidden: true,
    });
    fireEvent.click(business.children[2]!);
    expect(
      screen.queryByRole("radiogroup", {
        name: "How much News counts",
        hidden: true,
      })
    ).not.toBeInTheDocument();
    press("Run backtest");

    await waitFor(() => expect(confirmRules).toHaveBeenCalled());
    expect(setRule).toHaveBeenCalledWith("s1", {
      type: "pick-top",
      by: "score",
      count: 3,
      weights: { business: 2 },
    });
  });

  it("keeps the latest part unseen when asked to", async () => {
    await open({ mode: "again" });
    press("All settings");
    press("Keep the latest 30% unseen", "radio");

    press("Run backtest");

    await waitFor(() =>
      expect(rerunBacktest).toHaveBeenCalledWith("s1", { holdBack: true })
    );
  });

  it("runs a finished backtest again when only the settings change", async () => {
    await open({ mode: "again" });
    press("All settings");
    press("Quarterly", "radio");

    press("Run backtest");

    await waitFor(() =>
      expect(rerunBacktest).toHaveBeenCalledWith("s1", { rebalanceDays: 63 })
    );
    expect(confirmRules).not.toHaveBeenCalled();
  });

  it("says a changed rule makes a new version, and confirms it", async () => {
    await open({ mode: "again" });
    press("10%", "radio");
    expect(screen.getByText(/becomes a new version/)).toBeInTheDocument();

    press("Run backtest");

    await waitFor(() => expect(confirmRules).toHaveBeenCalled());
    expect(rerunBacktest).not.toHaveBeenCalled();
  });

  it("won't run with a period too short to test, and says why", async () => {
    await open();
    press("All settings");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Days tested" }), {
      target: { value: "30" },
    });

    expect(screen.getByRole("alert")).toHaveTextContent("90");
    expect(screen.getByRole("button", { name: "Run backtest" })).toBeDisabled();
  });
});
