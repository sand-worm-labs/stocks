import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useStartStrategy } from "@/components/Brief/useStartStrategy";
import { readPendingBrief } from "@/lib/brief/pending";
import { ApiError, createStrategy } from "@/lib/strategies/client";

const push = vi.fn();
const openSignIn = vi.fn();
const wallet = vi.hoisted(() => ({ status: "off" }));
vi.mock("@/components/scaffold-eth/WalletContext", () => ({
  useWallet: () => ({ ...wallet, isSignedIn: false, openSignIn }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));
vi.mock("@/lib/strategies/client", async actual => ({
  ...(await actual<typeof import("@/lib/strategies/client")>()),
  createStrategy: vi.fn(),
}));

const IDEA = "Chip makers for five years";

describe("sending an idea", () => {
  beforeEach(() => {
    sessionStorage.clear();
    push.mockClear();
    openSignIn.mockClear();
    wallet.status = "off";
  });

  it("opens sign-in over the page for someone signed out, and keeps the idea", async () => {
    wallet.status = "ready";
    vi.mocked(createStrategy).mockRejectedValue(
      new ApiError("Sign in first", 401)
    );
    const { result } = renderHook(() => useStartStrategy());

    await act(() => result.current.start(IDEA));

    expect(openSignIn).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(readPendingBrief()).toBe(IDEA);
  });

  it("uses the sign-in page where there is no popup to open", async () => {
    vi.mocked(createStrategy).mockRejectedValue(
      new ApiError("Sign in first", 401)
    );
    const { result } = renderHook(() => useStartStrategy());

    await act(() => result.current.start(IDEA));

    expect(readPendingBrief()).toBe(IDEA);
    expect(push).toHaveBeenCalledWith("/signin?next=%2F");
  });

  it("opens the strategy for someone signed in, keeping nothing back", async () => {
    vi.mocked(createStrategy).mockResolvedValue({ id: "abc" });
    const { result } = renderHook(() => useStartStrategy());

    await act(() => result.current.start(IDEA));

    expect(readPendingBrief()).toBeNull();
    expect(push).not.toHaveBeenCalledWith("/signin?next=%2F");
  });
});
