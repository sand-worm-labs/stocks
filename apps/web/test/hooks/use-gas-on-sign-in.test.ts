import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useGasOnSignIn } from "@/hooks/scaffold-eth/use-gas-on-sign-in";

const topUpGas = vi.fn();
vi.mock("@/lib/wallet/gas", () => ({
  topUpGas: (address: string, token?: string) => topUpGas(address, token),
}));

const readToken = () => "jwt";

beforeEach(() => {
  topUpGas.mockReset();
  topUpGas.mockResolvedValue("sent");
});

describe("useGasOnSignIn", () => {
  it("asks for the wallet's gas once the person is signed in and the wallet is known", () => {
    renderHook(() => useGasOnSignIn(true, "0xAbC", readToken));
    expect(topUpGas).toHaveBeenCalledWith("0xAbC", "jwt");
  });

  it("asks for nothing before sign-in, or before there is a wallet", () => {
    renderHook(() => useGasOnSignIn(false, "0xabc", readToken));
    renderHook(() => useGasOnSignIn(true, undefined, readToken));
    expect(topUpGas).not.toHaveBeenCalled();
  });

  it("asks once for a wallet, however often the page draws again", () => {
    const { rerender } = renderHook(
      ({ address }) => useGasOnSignIn(true, address, readToken),
      { initialProps: { address: "0xabc" } }
    );
    rerender({ address: "0xABC" });
    rerender({ address: "0xabc" });
    expect(topUpGas).toHaveBeenCalledTimes(1);
  });

  it("asks again for a different wallet", () => {
    const { rerender } = renderHook(
      ({ address }) => useGasOnSignIn(true, address, readToken),
      { initialProps: { address: "0xabc" } }
    );
    rerender({ address: "0xdef" });
    expect(topUpGas).toHaveBeenCalledTimes(2);
  });

  it("asks again until the gas is given, as a new account asks before its session is made", async () => {
    vi.useFakeTimers();
    topUpGas.mockResolvedValueOnce("Sign in first");
    renderHook(() => useGasOnSignIn(true, "0xabc", readToken));
    await vi.runAllTimersAsync();
    expect(topUpGas).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
