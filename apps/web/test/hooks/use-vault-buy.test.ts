import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useVaultBuy } from "@/hooks/use-vault-buy";
import { ApiError } from "@/lib/strategies/client";
import {
  findStrategyVault,
  planAllowBuying,
  planDeposit,
  planVault,
  recordVault,
} from "@/lib/vault/client";

const send = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/components/scaffold-eth/WalletContext", () => ({
  useWallet: () => ({ address: "0xme", send }),
}));
vi.mock("@/services/web3/testnet-client", () => ({
  testnetClient: {
    waitForTransactionReceipt: vi.fn().mockResolvedValue({ status: "success" }),
  },
}));
vi.mock("@/utils/scaffold-eth/usdc-changed", () => ({
  announceUsdcChanged: vi.fn(),
}));
vi.mock("@/lib/vault/client", () => ({
  findStrategyVault: vi.fn(),
  planVault: vi.fn(),
  recordVault: vi.fn(),
  planDeposit: vi.fn(),
  planAllowBuying: vi.fn(),
}));

const plan = (...labels: string[]) => ({
  chainId: 84532,
  calls: labels.map(label => ({ label, to: "0xto", data: "0x" }) as const),
});

beforeEach(() => {
  vi.clearAllMocks();
  send.mockResolvedValue("0xhash");
  vi.mocked(planDeposit).mockResolvedValue(plan("Allow USDC", "Deposit"));
  vi.mocked(planAllowBuying).mockResolvedValue(plan("Allow buying"));
});

describe("putting a waiting buy's cash in the strategy's vault", () => {
  it("makes the vault the first time, then puts the cash in", async () => {
    vi.mocked(findStrategyVault).mockResolvedValue(undefined);
    vi.mocked(planVault).mockResolvedValue(plan("Make the vault"));
    vi.mocked(recordVault).mockResolvedValue({ address: "0xvault" });
    const { result } = renderHook(() => useVaultBuy("s1"));

    await act(() => result.current.putIn(400));

    expect(recordVault).toHaveBeenCalledWith("s1", "0xme", "0xhash");
    expect(planDeposit).toHaveBeenCalledWith("0xvault", "0xme", 400);
    // Made, then the two of the deposit, then the OK to buy
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("puts it in the vault the strategy already has", async () => {
    vi.mocked(findStrategyVault).mockResolvedValue("0xvault");
    const { result } = renderHook(() => useVaultBuy("s1"));

    await act(() => result.current.putIn(100));

    expect(planVault).not.toHaveBeenCalled();
    expect(planDeposit).toHaveBeenCalledWith("0xvault", "0xme", 100);
  });

  it("goes on when the vault doesn't ask before buying", async () => {
    vi.mocked(findStrategyVault).mockResolvedValue("0xvault");
    vi.mocked(planAllowBuying).mockRejectedValue(
      new ApiError("This vault doesn't ask before buying", 422)
    );
    const { result } = renderHook(() => useVaultBuy("s1"));

    await act(() => result.current.putIn(100));

    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.isBusy).toBe(false);
  });
});
