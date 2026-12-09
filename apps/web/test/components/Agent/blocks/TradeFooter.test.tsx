import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AgentContext } from "@/components/Agent/AgentContext";
import { TradeFooter } from "@/components/Agent/blocks/TradeFooter";

const sign = vi.fn();
const decide = vi.fn();
const request = { action: "buy", amount: 100, slippageBps: 50 };
const plan = { chainId: 1, calls: [], legs: [], total: 100 };
let quote: { plan?: typeof plan; request?: typeof request };

vi.mock("@/hooks/use-trade-quote", () => ({ useTradeQuote: () => quote }));
vi.mock("@/hooks/scaffold-eth/use-wallet-trade", () => ({
  useWalletTrade: () => ({ trade: sign, step: undefined, isTrading: false }),
  tradeError: (error: unknown) => String(error),
}));
vi.mock("@/hooks/scaffold-eth/useWalletUsdc", () => ({
  useWalletUsdc: () => ({ chain: undefined, reading: "loading" }),
}));
vi.mock("@/components/scaffold-eth/WalletContext", () => ({
  useWallet: () => ({ address: "0xabc" }),
}));
vi.mock("@/components/scaffold-eth/GetTestUsdcButton", () => ({
  GetTestUsdcButton: () => null,
}));
vi.mock("@/components/Trading/QuoteLines", () => ({
  QuoteLines: () => <p>The quote</p>,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const renderFooter = () =>
  render(
    <AgentContext.Provider value={{ send: vi.fn(), decide }}>
      <TradeFooter
        messageId="m1"
        trade={{ action: "buy", amount: 100 }}
        confirmLabel="Buy 100.00 USDC"
        strategyId="s1"
      />
    </AgentContext.Provider>
  );

describe("TradeFooter", () => {
  beforeEach(() => {
    sign.mockReset();
    decide.mockReset();
    quote = { plan, request };
  });

  it("signs the quoted trade in the wallet, then closes the card", async () => {
    sign.mockResolvedValue(plan);
    renderFooter();

    fireEvent.click(screen.getByRole("button", { name: "Buy 100.00 USDC" }));

    await waitFor(() => expect(decide).toHaveBeenCalledWith("m1", "confirm"));
    expect(sign).toHaveBeenCalledWith(request);
  });

  it("leaves the card open when the wallet turns it down, so it can be tried again", async () => {
    sign.mockRejectedValue(new Error("User rejected"));
    renderFooter();

    fireEvent.click(screen.getByRole("button", { name: "Buy 100.00 USDC" }));

    await waitFor(() => expect(sign).toHaveBeenCalled());
    expect(decide).not.toHaveBeenCalled();
  });

  it("can't be pressed before there is a price to show", () => {
    quote = {};
    renderFooter();

    expect(
      (
        screen.getByRole("button", {
          name: "Buy 100.00 USDC",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });

  it("cancels without touching the wallet", () => {
    renderFooter();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(decide).toHaveBeenCalledWith("m1", "cancel");
    expect(sign).not.toHaveBeenCalled();
  });
});
