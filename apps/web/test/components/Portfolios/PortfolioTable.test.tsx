import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PortfolioTable } from "@/components/Portfolios/PortfolioTable";
import { useSelection } from "@/components/Portfolios/useSelection";
import type { Portfolio } from "@/types/portfolios";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/strategies",
}));

const strategy = (name: string, createdAt: string): Portfolio => ({
  id: name,
  own: true,
  name,
  brief: "",
  status: "draft",
  createdAt,
  holdings: [],
  cash: 0,
  series: [],
});

const strategies = [
  strategy("Newer", "2026-12-02T00:00:00Z"),
  strategy("Older", "2026-12-01T00:00:00Z"),
];

function Table() {
  const selection = useSelection(strategies);
  return (
    <PortfolioTable
      portfolios={strategies}
      mode="testnet"
      initialSorting={[{ id: "created", desc: true }]}
      selection={selection}
    />
  );
}

const order = () =>
  screen
    .getAllByRole("checkbox", { name: /^Select (Newer|Older)$/ })
    .map(box => box.getAttribute("aria-label"));

describe("ticking strategies in the list", () => {
  it("moves a ticked one to the top, and back when unticked, without opening it", () => {
    render(<Table />);
    expect(order()).toEqual(["Select Newer", "Select Older"]);

    fireEvent.click(screen.getByRole("checkbox", { name: "Select Older" }));
    expect(order()).toEqual(["Select Older", "Select Newer"]);

    fireEvent.click(screen.getByRole("checkbox", { name: "Select Older" }));
    expect(order()).toEqual(["Select Newer", "Select Older"]);
    expect(push).not.toHaveBeenCalled();
  });

  it("ticks every one from the header", () => {
    render(<Table />);
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select all strategies" })
    );

    expect(
      screen.getByRole("checkbox", { name: "Select Newer" })
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Select Older" })
    ).toBeChecked();
  });
});
