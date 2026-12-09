import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { ExposureCard } from "@/components/Stock/ExposureCard";
import type { Portfolio } from "@/types/portfolios";

const exposure = (n: number) => ({
  portfolio: {
    id: `strategy-${n}`,
    name: `Strategy ${n}`,
    startedAt: "2026-11-10T10:00:00",
  } as Portfolio,
  // The first is the biggest, so the list stays in the order it is made in
  value: 1000 - n,
  weight: 0.2,
  gain: n,
  gainRate: 0.01,
});

describe("ExposureCard", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("lists the strategies six at a time, with the way to the rest", () => {
    render(
      <ExposureCard
        exposures={Array.from({ length: 12 }, (_, i) => exposure(i + 1))}
      />
    );

    expect(screen.getAllByRole("link")).toHaveLength(6);
    expect(screen.getByText("1–6 of 12")).toBeTruthy();
    expect(screen.getByText("Strategy 1")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Next page"));
    expect(screen.getByText("7–12 of 12")).toBeTruthy();
    expect(screen.getByText("Strategy 7")).toBeTruthy();
    expect(screen.queryByText("Strategy 1")).toBeNull();

    expect(screen.getAllByRole("link")).toHaveLength(6);
    expect(screen.queryByLabelText("Next page")?.hasAttribute("disabled")).toBe(
      true
    );
  });

  it("puts where the most is held first, and says how many strategies there are", () => {
    render(
      <ExposureCard exposures={[exposure(3), exposure(1), exposure(2)]} />
    );

    const names = screen
      .getAllByRole("link")
      .map(link => link.textContent ?? "");
    expect(names[0]).toContain("Strategy 1");
    expect(names[2]).toContain("Strategy 3");
    expect(screen.getByText(/3 strategies/)).toBeTruthy();
  });

  it("shows no page controls when everything fits on one page", () => {
    render(<ExposureCard exposures={[exposure(1), exposure(2)]} />);

    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.queryByLabelText("Next page")).toBeNull();
  });

  it("says so when the stock is not held", () => {
    render(<ExposureCard exposures={[]} />);

    expect(screen.getByText("You don't hold this stock yet.")).toBeTruthy();
  });
});
