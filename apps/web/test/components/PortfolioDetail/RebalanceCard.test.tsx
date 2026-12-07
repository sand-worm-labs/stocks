import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RebalanceCard } from "@/components/PortfolioDetail/RebalanceCard";

const refresh = vi.fn();
const preview = vi.fn();
const apply = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/strategies/client", () => ({
  previewRebalance: (...args: unknown[]) => preview(...args),
  applyRebalance: (...args: unknown[]) => apply(...args),
  getErrorMessage: (error: unknown) => String(error),
}));

const needed = {
  plan: {
    isNeeded: true,
    value: 100,
    drift: 0.05,
    cap: 0.35,
    trades: [
      {
        symbol: "MCDc",
        side: "sell",
        units: 0.23,
        price: 282.59,
        value: 65,
        fee: 0.2,
      },
    ],
    fees: 0.2,
    after: [{ symbol: "MCDc", weight: 0.35 }],
    cashAfter: 64.8,
  },
  approval: "the.approval",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("putting a strategy back inside its cap", () => {
  it("trades nothing until it has shown what it would trade", async () => {
    preview.mockResolvedValue(needed);
    render(<RebalanceCard id="s1" />);
    expect(apply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Check balance" }));

    expect(preview).toHaveBeenCalledWith("s1");
    expect(
      await screen.findByRole("list", { name: "Trades" })
    ).toHaveTextContent("Sell MCDc");
    expect(screen.getByText(/Fees about 0\.20 USDC/)).toBeInTheDocument();
    expect(apply).not.toHaveBeenCalled();
  });

  it("makes exactly what was shown, with the approval it was given, and then looks again at the page", async () => {
    preview.mockResolvedValue(needed);
    apply.mockResolvedValue({ traded: 1 });
    render(<RebalanceCard id="s1" />);

    fireEvent.click(screen.getByRole("button", { name: "Check balance" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Make these trades" })
    );

    await waitFor(() =>
      expect(apply).toHaveBeenCalledWith("s1", "the.approval")
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("says there is nothing to trade, and offers nothing to apply, when every stock is inside", async () => {
    preview.mockResolvedValue({
      plan: { ...needed.plan, isNeeded: false, trades: [], fees: 0 },
    });
    render(<RebalanceCard id="s1" />);

    fireEvent.click(screen.getByRole("button", { name: "Check balance" }));

    expect(await screen.findByText(/nothing to trade/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Make these trades" })
    ).not.toBeInTheDocument();
  });

  it("goes back to the start when it is cancelled, and when the strategy changed, so it is looked at again and never applied from what was seen", async () => {
    preview.mockResolvedValue(needed);
    apply.mockRejectedValue(new Error("changed since it was previewed"));
    render(<RebalanceCard id="s1" />);

    fireEvent.click(screen.getByRole("button", { name: "Check balance" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("button", { name: "Check balance" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Check balance" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Make these trades" })
    );
    expect(
      await screen.findByRole("button", { name: "Check balance" })
    ).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
});
