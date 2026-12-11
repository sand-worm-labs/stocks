import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ModelWorkspace } from "@/components/Workspace/ModelWorkspace";
import { useResearchInStudio } from "@/components/Workspace/OpenResearchContext";
import { useCover } from "@/components/Workspace/WorkspaceCover";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/strategies/s1",
  useParams: () => ({ id: "s1" }),
}));
vi.mock("@/hooks/use-idea-coverage", () => ({
  useIdeaCoverage: () => undefined,
}));
vi.mock("@/lib/strategies/client", () => ({
  confirmRules: vi.fn(),
  finishResearch: vi.fn().mockResolvedValue({ stage: "researching" }),
  retryResearch: vi.fn(),
  getErrorMessage: (error: unknown) => String(error),
}));
// The studio's list reads what research has left in the conversation
vi.mock("@/lib/agent/client", () => ({
  loadThread: vi.fn().mockResolvedValue({ messages: [] }),
}));
// The notebook reads the strategy's conversation; it has a test of its own
vi.mock("@/components/Notebook/StrategyNotebook", () => ({
  StrategyNotebook: () => null,
}));
vi.mock("@/components/Strategy/StrategyManage", () => ({
  StrategyManage: () => null,
}));
vi.mock("@/components/Workspace/EditableName", () => ({
  EditableName: ({ name }: { name: string }) => <h1>{name}</h1>,
}));
vi.mock("@/components/Workspace/SourcesPanel", () => ({
  SourcesPanel: () => null,
}));

const show = (props: {
  stage: "researching" | "ready";
  hasResult: boolean;
  real?: boolean;
}) =>
  render(
    <ModelWorkspace
      id="s1"
      real={props.real ?? true}
      hasResult={props.hasResult}
      stage={props.stage}
      research={{
        startedAt: "2026-11-28T10:00:00Z",
        mode: "waiting",
        runner: "sandworm",
      }}
      agents={{ rules: null, researching: null, ready: null }}
      name="Steady leaders"
      brief="Big steady companies"
      rules={<p>The rules</p>}
      confirmedRules={<p>The confirmed rules</p>}
      plan="Spend 1,000 USDC"
      verdict={<span>Worth a look</span>}
      report={<article>The real report</article>}
      buy={<button type="button">Buy</button>}
    />
  );

describe("the report taking its place when research is done", () => {
  it("shows no report and no way to buy while the backtest runs", () => {
    show({ stage: "researching", hasResult: false });
    expect(screen.queryByText("The real report")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Buy" })
    ).not.toBeInTheDocument();
  });

  it("can be bought without a backtest: no report, but the same way to buy", () => {
    show({ stage: "ready", hasResult: false });
    expect(screen.queryByText("The real report")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy" })).toBeInTheDocument();
  });

  it("shows the report once it has arrived", () => {
    show({ stage: "ready", hasResult: true });
    expect(screen.getByText("The real report")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Buy" }).length
    ).toBeGreaterThan(0);
  });

  it("shows the demo strategy's report, which has no real run to wait for", () => {
    show({ stage: "ready", hasResult: false, real: false });
    expect(screen.getByText("The real report")).toBeInTheDocument();
  });
});

describe("the rules after they are confirmed", () => {
  it("are the confirmed view, not the place they are set", () => {
    show({ stage: "researching", hasResult: false });
    fireEvent.click(screen.getByRole("tab", { name: "Rules" }));
    expect(screen.getByText("The confirmed rules")).toBeInTheDocument();
    expect(screen.queryByText("The rules")).not.toBeInTheDocument();
  });
});

describe("the backtest tab with nothing in it yet", () => {
  it("says it is being waited for while the run goes, not that there is none", () => {
    show({ stage: "researching", hasResult: false });
    fireEvent.click(screen.getByRole("tab", { name: "Backtest" }));
    expect(screen.getByText(/Waiting for the backtest/)).toBeInTheDocument();
    expect(screen.queryByText(/No backtest yet/)).not.toBeInTheDocument();
  });
});

// Stands in for the chat, which tells the page what the agent has just worked on
function AgentAddsResearch() {
  const research = useResearchInStudio();
  return (
    <button type="button" onClick={() => research?.follow?.("research")}>
      Agent adds research
    </button>
  );
}

describe("the tabs while the agent works", () => {
  const agent = <AgentAddsResearch />;
  const open = () =>
    render(
      <ModelWorkspace
        id="s1"
        real={false}
        hasResult={false}
        stage="rules"
        agents={{ rules: agent, researching: agent, ready: agent }}
        name="Steady leaders"
        brief="Big steady companies"
        rules={<button type="button">A rule</button>}
        confirmedRules={null}
        plan="Spend 1,000 USDC"
        verdict={null}
        report={null}
        buy={null}
      />
    );
  // The chat is drawn while another tab is shown, as it runs the research from there
  const addResearch = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Agent adds research", hidden: true })
    );
  it("turns to the research when they haven't touched them", () => {
    open();

    addResearch();

    expect(screen.getByRole("region", { name: "Research" })).toBeVisible();
  });

  it("stays on the rules once they have", () => {
    open();
    fireEvent.pointerDown(screen.getByRole("button", { name: "A rule" }));

    addResearch();

    expect(screen.getByRole("button", { name: "A rule" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Research" })).toBeNull();
  });

  it("doesn't take the person away from the chat they are reading", () => {
    open();
    fireEvent.click(screen.getByRole("tab", { name: "Chat" }));

    addResearch();

    expect(screen.getByRole("tab", { name: "Chat" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
});

describe("the source count over the chat", () => {
  it("opens the sources in the studio", () => {
    const Chat = () => {
      const cover = useCover();
      return (
        <button type="button" onClick={cover?.onOpenSources}>
          1 source
        </button>
      );
    };
    render(
      <ModelWorkspace
        id="s1"
        real
        hasResult={false}
        stage="rules"
        agents={{ rules: <Chat />, researching: null, ready: null }}
        name="Chinese Stocks"
        brief="China stocks"
        rules={<p>The rules</p>}
        confirmedRules={null}
        plan=""
        verdict={null}
        report={null}
        buy={null}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "1 source" }));

    expect(screen.getByRole("tab", { name: "Sources" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
});
