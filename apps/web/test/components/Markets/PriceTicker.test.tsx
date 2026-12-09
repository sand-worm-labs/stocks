import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PriceTicker } from "@/components/Markets/PriceTicker";

vi.mock("@/components/Markets/LiveMarket", () => ({
  useLiveMarketContext: () => ({ quotes: {}, status: "live" }),
}));

const tokens = [
  {
    id: "AAPL",
    address: "0xaapl",
    symbol: "AAPL",
    price: 200,
    change24h: 0.01,
  },
  {
    id: "NVDA",
    address: "0xnvda",
    symbol: "NVDA",
    price: 130,
    change24h: -0.02,
  },
];

describe("PriceTicker", () => {
  it("lists each stock once for a screen reader, not once per run of the loop", () => {
    render(<PriceTicker tokens={tokens} />);

    expect(screen.getAllByRole("link")).toHaveLength(tokens.length);
  });

  it("can be stopped and started again", () => {
    const { container } = render(<PriceTicker tokens={tokens} />);
    const track = container.querySelector("ul");

    fireEvent.click(
      screen.getByRole("button", { name: "Pause moving prices" })
    );
    expect(track?.getAttribute("data-paused")).toBe("true");

    fireEvent.click(screen.getByRole("button", { pressed: true }));
    expect(track?.getAttribute("data-paused")).toBe("false");
  });
});
