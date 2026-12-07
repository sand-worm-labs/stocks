import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DeleteSelectedBar } from "@/components/Portfolios/DeleteSelectedBar";
import * as client from "@/lib/strategies/client";
import type { Portfolio } from "@/types/portfolios";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/strategies/client");

const api = vi.mocked(client);

const strategy = (id: string, over: Partial<Portfolio> = {}): Portfolio => ({
  id,
  own: true,
  name: id,
  brief: "",
  status: "draft",
  createdAt: "2026-12-01T00:00:00Z",
  holdings: [],
  cash: 0,
  series: [],
  ...over,
});

const held = [{ symbol: "AAPL", units: 1, entryPrice: 1, value: 1, cost: 1 }];

const show = (selected: Portfolio[], onClear = vi.fn()) =>
  render(
    <DeleteSelectedBar
      selection={{
        selected,
        selectable: selected,
        isSelected: () => true,
        select: vi.fn(),
        clear: onClear,
      }}
    />
  );

beforeEach(() => {
  vi.clearAllMocks();
  api.getErrorMessage.mockImplementation(error => String(error));
  api.deleteStrategy.mockResolvedValue({ deletedAt: "2026-12-03T00:00:00Z" });
});

describe("deleting several strategies", () => {
  it("shows nothing until one is ticked", () => {
    show([]);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("closes only the live ones, and leaves out what the wallet would have to sign", async () => {
    api.closeStrategy.mockResolvedValue({ status: "closed", takenOut: 1 });
    const onClear = vi.fn();
    const selected = [
      strategy("draft"),
      strategy("simulated", {
        status: "live",
        trading: "simulated",
        holdings: held,
      }),
      strategy("wallet", { status: "live", trading: "wallet", holdings: held }),
    ];
    show(selected, onClear);
    fireEvent.click(screen.getByRole("button", { name: "Delete 3" }));

    expect(
      await screen.findByText(/Your wallet has to sign the sale/)
    ).toBeInTheDocument();
    expect(api.deleteStrategy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Sell and delete" }));
    await waitFor(() => expect(onClear).toHaveBeenCalled());
    expect(api.closeStrategy.mock.calls).toEqual([["simulated"]]);
    expect(api.deleteStrategy.mock.calls).toEqual([["draft"], ["simulated"]]);
  });

  it("goes on to the rest when one fails, and says which", async () => {
    api.deleteStrategy.mockRejectedValueOnce(new Error("nope"));
    const { toast } = await import("sonner");
    show([strategy("first"), strategy("second")]);
    fireEvent.click(screen.getByRole("button", { name: "Delete 2" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Move to trash" })
    );

    await waitFor(() => expect(api.deleteStrategy).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't delete first",
        expect.anything()
      )
    );
  });
});
