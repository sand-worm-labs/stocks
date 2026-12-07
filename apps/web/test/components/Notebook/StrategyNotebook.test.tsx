import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { StrategyNotebook } from "@/components/Notebook/StrategyNotebook";
import { loadThread } from "@/lib/agent/client";
import { mapNotebooksByMessage } from "@/lib/notebook/links";

vi.mock("@/lib/agent/client", () => ({ loadThread: vi.fn() }));
vi.mock("@/lib/notebook/links", () => ({
  mapNotebooksByMessage: vi.fn(),
  isBeingResearched: () => false,
  listNotebookSteps: () => 0,
}));
vi.mock("@/components/Notebook/NotebookPanel", () => ({
  NotebookPanel: ({ link }: { link: { documentId: string } }) => (
    <p>cells of {link.documentId}</p>
  ),
}));

vi.mock("next/font/local", () => ({
  default: () => ({ className: "font" }),
}));

// `as never` below: the component reads only the messages of a thread
const link = (documentId: string) => ({ workspaceId: "ws", documentId });

describe("StrategyNotebook", () => {
  it("shows the cells of the latest notebook in the strategy's conversation", async () => {
    vi.mocked(loadThread).mockResolvedValue({ messages: [] } as never);
    vi.mocked(mapNotebooksByMessage).mockReturnValue(
      new Map([
        ["m1", [link("first")]],
        ["m2", [link("latest")]],
      ]) as ReturnType<typeof mapNotebooksByMessage>
    );

    render(<StrategyNotebook strategyId="s1" />);

    expect(await screen.findByText("cells of latest")).toBeInTheDocument();
  });

  it("shows nothing while there is no notebook", () => {
    vi.mocked(loadThread).mockResolvedValue({ messages: [] } as never);
    vi.mocked(mapNotebooksByMessage).mockReturnValue(new Map());

    const { container } = render(<StrategyNotebook strategyId="s1" />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("StrategyNotebook while it is being written", () => {
  it("holds room for what is coming, even before there is a notebook", async () => {
    vi.mocked(loadThread).mockResolvedValue({ messages: [] } as never);
    vi.mocked(mapNotebooksByMessage).mockReturnValue(new Map());

    render(<StrategyNotebook strategyId="s1" isResearching isWriting />);

    expect(
      await screen.findByRole("status", { name: "Research on its way" })
    ).toBeInTheDocument();
  });
});
