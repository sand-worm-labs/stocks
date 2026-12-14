import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ResearchWaiting } from "@/components/Workspace/ResearchWaiting";
import { keepEarlierResult, listBacktests } from "@/lib/strategies/client";

vi.mock("@/lib/strategies/client", () => ({
  finishResearch: vi.fn().mockResolvedValue({ stage: "researching" }),
  retryResearch: vi.fn(),
  keepEarlierResult: vi.fn().mockResolvedValue({ stage: "ready" }),
  listBacktests: vi.fn().mockResolvedValue({ backtests: [] }),
  getErrorMessage: (error: unknown) => String(error),
}));

const show = (props: Partial<Parameters<typeof ResearchWaiting>[0]> = {}) =>
  render(
    <ResearchWaiting
      id="s1"
      running
      runner="sandworm"
      onDone={vi.fn()}
      {...props}
    />
  );

describe("the card for research that is waited on", () => {
  it("says Sandworm is researching while its own agent does it", () => {
    show();
    expect(
      screen.getByRole("heading", { name: "Sandworm is researching" })
    ).toBeInTheDocument();
  });

  it("says it is waiting for an agent, and how to ask it, when an agent from outside is to do the research", () => {
    show({ runner: "agent" });
    expect(
      screen.getByRole("heading", { name: "Waiting for your agent" })
    ).toBeInTheDocument();
    expect(screen.getByText(/Stocks MCP/)).toBeInTheDocument();
    expect(
      screen.queryByText("Sandworm is researching")
    ).not.toBeInTheDocument();
  });

  it("takes no room once the research is finished", () => {
    const { container } = show({ running: false });

    expect(container).toBeEmptyDOMElement();
  });

  it("says why it stopped, and offers to try again when Sandworm was doing it", () => {
    show({
      failure:
        "The research was interrupted when the server restarted. Try again.",
    });
    expect(
      screen.getByRole("heading", { name: "The research stopped" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/interrupted when the server restarted/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();
  });

  it("offers the earlier result when a run that stopped had one before it", async () => {
    const line = { version: 1, isShown: false, state: "ready" as const };
    vi.mocked(listBacktests).mockResolvedValueOnce({
      backtests: [{ ...line, isShown: true, state: "failed" }, line] as Awaited<
        ReturnType<typeof listBacktests>
      >["backtests"],
    });
    const onDone = vi.fn();
    show({ failure: "Something went wrong", onDone });

    fireEvent.click(
      await screen.findByRole("button", { name: "Keep the earlier result" })
    );

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(keepEarlierResult).toHaveBeenCalledWith("s1");
  });

  it("has no try again for an agent's run: it is the agent that is asked", () => {
    show({ runner: "agent", failure: "Something went wrong" });
    expect(
      screen.queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument();
  });

  it("shows what is happening now and the notebook, not a list of steps", () => {
    show({
      progress: [
        { label: "Read the idea", state: "done" },
        {
          label: "Sandworm researches",
          state: "running",
          note: "Writing “Prices”",
          url: "https://app.sandwormlab.xyz/n",
        },
        { label: "Results", state: "waiting" },
      ],
    });

    expect(screen.getByText(/Writing “Prices”/)).toBeInTheDocument();
    expect(screen.queryByText("Results")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /notebook/ })).toHaveAttribute(
      "href",
      "https://app.sandwormlab.xyz/n"
    );
  });
});
