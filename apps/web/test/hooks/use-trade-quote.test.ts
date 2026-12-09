import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useTradeQuote } from "@/hooks/use-trade-quote";
import { ApiError, planWalletTrade } from "@/lib/strategies/client";

vi.mock("@/components/scaffold-eth/WalletContext", () => ({
  useWallet: () => ({ address: "0xabc" }),
}));

vi.mock("@/lib/strategies/client", async importOriginal => ({
  ...(await importOriginal<typeof import("@/lib/strategies/client")>()),
  planWalletTrade: vi.fn(),
}));

describe("quoting a buy from a thin pool", () => {
  it("offers to buy anyway, then asks again with the person's yes", async () => {
    vi.mocked(planWalletTrade)
      .mockRejectedValueOnce(new ApiError("Thin pool", 409, "thin-pool"))
      .mockResolvedValue({ chainId: 1, calls: [], legs: [], total: 10 });
    const buy = { action: "buy", amount: 10 } as const;

    const { result } = renderHook(() => useTradeQuote("s1", buy));
    await waitFor(() => expect(result.current.acceptThinPool).toBeDefined());
    expect(result.current.request).toEqual(buy);

    act(() => result.current.acceptThinPool!());
    await waitFor(() => expect(result.current.plan).toBeDefined());
    expect(result.current.request).toEqual({ ...buy, buyThinPool: true });
    expect(planWalletTrade).toHaveBeenLastCalledWith("s1", {
      ...buy,
      buyThinPool: true,
      wallet: "0xabc",
    });
  });
});

describe("quoting a buy the rules allow only later", () => {
  it("offers to wait for them in the vault, with the amount asked for", async () => {
    vi.mocked(planWalletTrade).mockRejectedValue(
      new ApiError(
        "Your rule doesn't allow this buy yet",
        409,
        "waits-for-rules"
      )
    );

    const { result } = renderHook(() =>
      useTradeQuote("s1", { action: "buy", amount: 400 })
    );

    await waitFor(() => expect(result.current.waitingAmount).toBe(400));
    expect(result.current.acceptThinPool).toBeUndefined();
  });

  it("offers no wait for a rule that never allows the buy", async () => {
    vi.mocked(planWalletTrade).mockRejectedValue(
      new ApiError("Your rule doesn't allow this buy", 409)
    );

    const { result } = renderHook(() =>
      useTradeQuote("s1", { action: "buy", amount: 400 })
    );

    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.waitingAmount).toBeUndefined();
  });
});
