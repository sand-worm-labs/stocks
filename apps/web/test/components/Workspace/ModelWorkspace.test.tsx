import { render, screen } from "@testing-library/react";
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
vi.mock("@/components/Strategy/StrategyManage", () => ({
  StrategyManage: () => null,
}));
vi.mock("@/components/Workspace/EditableName", () => ({
  EditableName: ({ name }: { name: string }) => <h1>{name}</h1>,
}));
vi.mock("@/components/Flow/FlowLayout", () => ({
  FlowLayout: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock("@/components/Flow/StepProgress", () => ({ StepProgress: () => null }));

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
      breadcrumb={null}
      name="Steady leaders"
      brief="Big steady companies"
      rules={<p>The rules</p>}
      plan="Spend 1,000 USDC"
      verdict={<span>Worth a look</span>}
      report={<article>The real report</article>}
      buy={<button type="button">Buy</button>}
    />
  );

describe("the report taking its place when research is done", () => {
  it("holds the report's place with a skeleton while a real run is researching", () => {
    show({ stage: "researching", hasResult: false });
    expect(
      screen.getByRole("status", { name: "The report is being written" })
    ).toBeInTheDocument();
    expect(screen.queryByText("The real report")).not.toBeInTheDocument();
  });

  it("keeps the skeleton, and never shows the stand-in's report or the buy button, until the page has what the research found", () => {
    show({ stage: "ready", hasResult: false });
    expect(
      screen.getByRole("status", { name: "The report is being written" })
    ).toBeInTheDocument();
    expect(screen.queryByText("The real report")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Buy" })
    ).not.toBeInTheDocument();
  });

  it("swaps the skeleton for the report once it has arrived", () => {
    show({ stage: "ready", hasResult: true });
    expect(
      screen.queryByRole("status", { name: "The report is being written" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("The real report")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Buy" }).length
    ).toBeGreaterThan(0);
  });

  it("shows nothing of this for the demo strategy, which has no real run", () => {
    show({ stage: "ready", hasResult: false, real: false });
    expect(
      screen.queryByRole("status", { name: "The report is being written" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("The real report")).toBeInTheDocument();
  });
});
