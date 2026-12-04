import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ModelWorkspace } from "@/components/Workspace/ModelWorkspace";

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
  errorMessage: (error: unknown) => String(error),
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
  it.each(["researching", "ready"] as const)(
    "shows nothing in its place while a real run is %s and the page doesn't have it yet",
    stage => {
      show({ stage, hasResult: false });
      expect(screen.queryByText("The real report")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Buy" })
      ).not.toBeInTheDocument();
    }
  );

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
    fireEvent.click(screen.getByRole("button", { name: "Rules" }));
    expect(screen.getByText("The confirmed rules")).toBeInTheDocument();
    expect(screen.queryByText("The rules")).not.toBeInTheDocument();
  });
});
