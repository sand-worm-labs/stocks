import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useWalletTrade } from "@/hooks/scaffold-eth/use-wallet-trade";

const send = vi.fn();
const planWalletTrade = vi.fn();
const recordPending = vi.fn();
const waitForReceipt = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/scaffold-eth/WalletContext", () => ({
  useWallet: () => ({ address: "0xabc", send }),
}));
vi.mock("@/lib/strategies/client", () => ({
  getErrorMessage: String,
  planWalletTrade: (...args: unknown[]) => planWalletTrade(...args),
}));
vi.mock("@/lib/trade/pending", () => ({
  forgetPending: vi.fn(),
  keepPending: vi.fn(),
  readPending: () => undefined,
  recordPending: (...args: unknown[]) => recordPending(...args),
}));
vi.mock("@/services/web3/testnet-client", () => ({
  testnetClient: {
    waitForTransactionReceipt: (...args: unknown[]) => waitForReceipt(...args),
  },
}));
vi.mock("@/utils/scaffold-eth/usdc-changed", () => ({
  announceUsdcChanged: vi.fn(),
}));

const call = (label: string, isTrade?: boolean) => ({
  to: "0x1",
  data: "0x2",
  label,
  isTrade,
});

describe("useWalletTrade", () => {
  beforeEach(() => {
    send.mockReset();
    recordPending.mockReset();
    waitForReceipt.mockReset().mockResolvedValue({ status: "success" });
  });

  it("records every trade of a plan as it is mined, and never a leave", async () => {
    planWalletTrade.mockResolvedValue({
      chainId: 1,
      calls: [
        call("Allow trading NVDAc"),
        call("Sell what is over", true),
        call("Buy what is under", true),
      ],
      legs: [],
      total: 0,
    });
    send
      .mockResolvedValueOnce("0xleave")
      .mockResolvedValueOnce("0xsell")
      .mockResolvedValueOnce("0xbuy");
    const { result } = renderHook(() => useWalletTrade("s1"));

    await act(() => result.current.trade({ action: "rebalance" }));

    expect(send).toHaveBeenCalledTimes(3);
    expect(recordPending.mock.calls.map(([, trade]) => trade.hash)).toEqual([
      "0xsell",
      "0xbuy",
    ]);
  });

  it("keeps the first trade recorded when the second is turned down", async () => {
    planWalletTrade.mockResolvedValue({
      chainId: 1,
      calls: [call("Sell", true), call("Buy", true)],
      legs: [],
      total: 0,
    });
    send.mockResolvedValueOnce("0xsell").mockResolvedValueOnce("0xbuy");
    waitForReceipt
      .mockResolvedValueOnce({ status: "success" })
      .mockResolvedValueOnce({ status: "reverted" });
    const { result } = renderHook(() => useWalletTrade("s1"));

    let failure: unknown;
    await act(async () => {
      try {
        await result.current.trade({ action: "rebalance" });
      } catch (error) {
        failure = error;
      }
    });

    expect(String(failure)).toMatch(/turned it down/);
    expect(recordPending).toHaveBeenCalledTimes(1);
    expect(recordPending.mock.calls[0]?.[1].hash).toBe("0xsell");
  });

  it("records the last transaction of a plain trade, whose plan marks none", async () => {
    planWalletTrade.mockResolvedValue({
      chainId: 1,
      calls: [call("Allow trading USDC"), call("Buy")],
      legs: [],
      total: 0,
    });
    send.mockResolvedValueOnce("0xleave").mockResolvedValueOnce("0xbuy");
    const { result } = renderHook(() => useWalletTrade("s1"));

    await act(() => result.current.trade({ action: "close" }));

    expect(recordPending).toHaveBeenCalledWith("s1", {
      hash: "0xbuy",
      isClosing: true,
    });
  });
});
