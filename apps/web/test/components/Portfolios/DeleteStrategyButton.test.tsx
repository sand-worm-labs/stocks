import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DeleteStrategyButton } from "@/components/Portfolios/DeleteStrategyButton";
import * as client from "@/lib/strategies/client";
import type { Portfolio } from "@/types/portfolios";

const { refresh, push } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/strategies/client");

const api = vi.mocked(client);

const draft: Portfolio = {
  id: "s1",
  own: true,
  name: "Big tech",
  brief: "",
  status: "draft",
  createdAt: "2026-12-01T00:00:00Z",
  holdings: [],
  cash: 0,
  series: [],
};

beforeEach(() => vi.clearAllMocks());

describe("deleting a strategy from the list", () => {
  it("asks first, deletes on confirm, and the row behind never gets the clicks", async () => {
    api.deleteStrategy.mockResolvedValue({ deletedAt: "2026-12-03T00:00:00Z" });
    const openRow = vi.fn();
    render(
      <div onClick={openRow}>
        <DeleteStrategyButton portfolio={draft} />
      </div>
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete Big tech" }));
    expect(api.deleteStrategy).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByText(/Kept in the trash for 30 days/));
    fireEvent.click(screen.getByRole("button", { name: "Move to trash" }));

    await waitFor(() => expect(api.deleteStrategy).toHaveBeenCalledWith("s1"));
    expect(openRow).not.toHaveBeenCalled();
  });

  it("closes a live one before deleting it, and only when confirmed", async () => {
    api.closeStrategy.mockResolvedValue({ status: "closed", takenOut: 50 });
    api.deleteStrategy.mockResolvedValue({ deletedAt: "2026-12-03T00:00:00Z" });
    render(
      <DeleteStrategyButton
        portfolio={{ ...draft, status: "live", cash: 50 }}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete Big tech" }));

    expect(
      await screen.findByText(/The sale can.t be undone/)
    ).toBeInTheDocument();
    expect(api.closeStrategy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Sell and delete" }));
    await waitFor(() => expect(api.deleteStrategy).toHaveBeenCalledWith("s1"));
    expect(api.closeStrategy).toHaveBeenCalledBefore(api.deleteStrategy);
  });

  it("keeps a live one when it can't be closed", async () => {
    api.closeStrategy.mockRejectedValue(new Error("no price"));
    const { toast } = await import("sonner");
    render(<DeleteStrategyButton portfolio={{ ...draft, status: "live" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Big tech" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sell and delete" })
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't delete Big tech",
        expect.anything()
      )
    );
    expect(api.deleteStrategy).not.toHaveBeenCalled();
  });

  it("has no button for a made-up strategy", () => {
    render(<DeleteStrategyButton portfolio={{ ...draft, own: undefined }} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
