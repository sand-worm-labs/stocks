import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { VersionItem } from "@/components/Versions/VersionItem";
import { toRuleItem, toRunItem } from "@/lib/versions/items";
import type { BacktestLine, VersionCard } from "@/types/versions";

const card: VersionCard = {
  version: 1,
  isCurrent: false,
  createdAt: "2026-12-01T10:00:00.000Z",
  stocks: ["NVDAc", "MRVLc"],
  rules: ["Budget 500 USDC"],
  budget: 500,
  backtest: "ready",
  findings: {
    headline: "Beat the market",
    verdict: "Edge",
    metrics: [{ label: "Return", value: "+12%" }],
    sources: 3,
    isExample: false,
  },
  hasReport: true,
  notebooks: { research: "https://r1", backtest: "https://b1" },
};

const backtest: BacktestLine = {
  id: "run-2",
  number: 2,
  version: 1,
  rules: ["Budget 500 USDC"],
  stocks: ["NVDAc"],
  state: "ready",
  startedAt: "2026-12-02T10:00:00.000Z",
  notebookUrl: "https://b2",
  verdict: "Edge",
  headline: "Beat it again",
  isShown: false,
};

const move = (onMove = vi.fn()) => ({
  label: "Use this version",
  isBusy: false,
  onMove,
});

describe("a version's card, the same for rules, backtests and reports", () => {
  it("keeps what an earlier version found, with its notebooks", () => {
    render(<VersionItem {...toRuleItem(card, false, move())} />);
    expect(screen.getByText("Edge: Beat the market")).toBeInTheDocument();
    expect(screen.getByText("+12%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Research" })).toHaveAttribute(
      "href",
      "https://r1"
    );
  });

  it("goes back to it when asked", () => {
    const onMove = vi.fn();
    render(<VersionItem {...toRuleItem(card, false, move(onMove))} />);
    fireEvent.click(screen.getByRole("button", { name: "Use this version" }));
    expect(onMove).toHaveBeenCalled();
  });

  it("is only read once the strategy trades", () => {
    render(<VersionItem {...toRuleItem(card, true, move())} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows a backtest with the rules it tested and its own notebook", () => {
    render(<VersionItem {...toRunItem(backtest, false, move())} />);
    expect(screen.getByText("v2")).toBeInTheDocument();
    expect(screen.getByText(/rules v1/)).toBeInTheDocument();
    expect(screen.getByText("Budget 500 USDC")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Notebook" })).toHaveAttribute(
      "href",
      "https://b2"
    );
  });
});
