import { findResearchNotebook } from "@/features/agent/conversation/research-notebook";
import type { AgentBlock } from "@/features/agent/types/agent-message.types";
import type { ResearchRun } from "@/features/strategies/types/strategy-record";

const linkTo = (id: string, view = "notebook/edit") =>
  `https://sandworm.test/workspace/w/documents/${id.repeat(36)}/${view}`;
const RESEARCH = linkTo("a");
const BACKTEST = linkTo("b");

const worked = (notebookUrl?: string): AgentBlock => ({
  type: "tool-run",
  notebookUrl,
  steps: [],
});

// Only what is read of a run here
const run = (fields: object) => fields as ResearchRun;

describe("the research notebook of a conversation", () => {
  it("is the latest one worked in", () => {
    const blocks = [worked(linkTo("c")), worked(RESEARCH), worked()];

    expect(findResearchNotebook(blocks)).toBe(RESEARCH);
  });

  it("is never the one the backtest's report links to", () => {
    const report = run({ result: { notebook: { url: BACKTEST } } });
    // The same notebook, linked at one of its blocks
    const blocks = [worked(RESEARCH), worked(`${BACKTEST}?block=1`)];

    expect(findResearchNotebook(blocks, report)).toBe(RESEARCH);
  });

  it("is never the one a backtest is filling now", () => {
    const running = run({ progress: [{ url: BACKTEST }, {}] });

    expect(findResearchNotebook([worked(BACKTEST)], running)).toBeUndefined();
  });

  it("is never one a backtest run was told in", () => {
    const told: AgentBlock = {
      type: "sandworm-run",
      status: "done",
      notebookUrl: BACKTEST,
      parts: [],
    };
    const blocks = [worked(RESEARCH), told, worked(linkTo("b", "notebook"))];

    expect(findResearchNotebook(blocks)).toBe(RESEARCH);
  });
});
