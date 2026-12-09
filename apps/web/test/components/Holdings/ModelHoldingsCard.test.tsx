import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ModelHoldingsCard } from "@/components/Holdings/ModelHoldingsCard";
import type { ModelHoldings } from "@/lib/holdings/groups";
import type { Portfolio } from "@/types/portfolios";

const model = {
  portfolio: {
    id: "steady-leaders",
    name: "Steady leaders",
    brief: "Big companies that hold up",
    createdAt: "2026-11-10T10:00:00",
    series: [],
  } as unknown as Portfolio,
  index: 0,
  value: 1200,
  rows: [
    {
      symbol: "AAPL",
      name: "Apple Inc.",
      entryPrice: 200,
      value: 1200,
      weight: 1,
      cost: 1000,
      gain: 200,
      gainRate: 0.2,
    },
  ],
} as unknown as ModelHoldings;

describe("ModelHoldingsCard", () => {
  it("keeps the strategy's link and the button that opens its stocks apart", () => {
    render(<ModelHoldingsCard model={model} open={false} />);

    const link = screen.getByRole("link", { name: "Steady leaders" });
    const toggle = screen.getByRole("button", { expanded: false });

    expect(toggle.contains(link)).toBe(false);
    expect(screen.queryByText(/bought at/)).toBeNull();
  });

  it("shows the stocks when the button is pressed, and hides them on the next press", () => {
    render(<ModelHoldingsCard model={model} open={false} />);

    fireEvent.click(screen.getByRole("button", { expanded: false }));
    expect(screen.getByText(/bought at/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { expanded: true }));
    expect(screen.queryByText(/bought at/)).toBeNull();
  });

  it("starts open when it is asked to", () => {
    render(<ModelHoldingsCard model={model} open />);

    expect(screen.getByRole("button", { expanded: true })).toBeTruthy();
    expect(screen.getByText(/bought at/)).toBeTruthy();
  });
});
