import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { VersionCardView } from "@/components/Versions/VersionCardView";
import type { VersionCard } from "@/types/versions";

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

describe("a version's card", () => {
  it("keeps what an earlier version found, with its notebooks", () => {
    render(
      <VersionCardView
        card={card}
        isTrading={false}
        isBusy={false}
        onGoTo={vi.fn()}
      />
    );
    expect(screen.getByText("Edge: Beat the market")).toBeInTheDocument();
    expect(screen.getByText("+12%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Research" })).toHaveAttribute(
      "href",
      "https://r1"
    );
  });

  it("goes back to it when asked", () => {
    const onGoTo = vi.fn();
    render(
      <VersionCardView
        card={card}
        isTrading={false}
        isBusy={false}
        onGoTo={onGoTo}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Use this version" }));
    expect(onGoTo).toHaveBeenCalledWith(1);
  });

  it("is only read once the strategy trades", () => {
    render(
      <VersionCardView card={card} isTrading isBusy={false} onGoTo={vi.fn()} />
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
