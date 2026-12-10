import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";

const findPublicNotebookUrl = vi.fn();
vi.mock("@/lib/notebook/public", () => ({
  findPublicNotebookUrl: (url: string) => findPublicNotebookUrl(url),
}));

const NOTEBOOK =
  "https://app.sandworm.test/workspace/11111111-1111-4111-8111-111111111111/documents/22222222-2222-4222-8222-222222222222/notebook/edit";

describe("PublicNotebookLink", () => {
  const tab = {
    location: { href: "" },
    opener: {} as unknown,
    close: vi.fn(),
  };

  beforeEach(() => {
    tab.location.href = "";
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    findPublicNotebookUrl.mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  const renderLink = () =>
    render(
      <PublicNotebookLink url={NOTEBOOK}>Open notebook</PublicNotebookLink>
    );

  it("opens a tab at once and sends it to the page anyone can open", async () => {
    findPublicNotebookUrl.mockResolvedValue(
      "https://app.sandworm.test/notebooks/abc"
    );
    renderLink();

    fireEvent.click(screen.getByRole("link", { name: "Open notebook" }));

    expect(window.open).toHaveBeenCalledWith("", "_blank");
    await waitFor(() =>
      expect(tab.location.href).toBe("https://app.sandworm.test/notebooks/abc")
    );
    expect(tab.opener).toBeNull();
  });

  it("never goes to the editor: when it can't be shared, the tab is closed", async () => {
    findPublicNotebookUrl.mockRejectedValue(new Error("no"));
    renderLink();

    fireEvent.click(screen.getByRole("link", { name: "Open notebook" }));

    await waitFor(() => expect(tab.close).toHaveBeenCalled());
    expect(tab.location.href).toBe("");
  });

  it("opens the public view with a modifier key held too", () => {
    findPublicNotebookUrl.mockResolvedValue(NOTEBOOK);
    renderLink();

    fireEvent.click(screen.getByRole("link", { name: "Open notebook" }), {
      metaKey: true,
    });

    expect(findPublicNotebookUrl).toHaveBeenCalledWith(NOTEBOOK);
  });

  it("is a plain link to a notebook that is already published, which needs no login", () => {
    const shared = "https://app.sandworm.test/notebooks/abc";
    render(
      <PublicNotebookLink url={NOTEBOOK} publicUrl={shared}>
        Open notebook
      </PublicNotebookLink>
    );

    const link = screen.getByRole("link", { name: "Open notebook" });
    fireEvent.click(link);

    expect(link.getAttribute("href")).toBe(shared);
    expect(findPublicNotebookUrl).not.toHaveBeenCalled();
  });

  it("keeps the notebook's own address as the link", () => {
    renderLink();
    expect(
      screen.getByRole("link", { name: "Open notebook" }).getAttribute("href")
    ).toBe(NOTEBOOK);
  });
});
