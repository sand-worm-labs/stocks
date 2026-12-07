import { describe, expect, it } from "vitest";

import { isBeingResearched, mapNotebooksByMessage } from "@/lib/notebook/links";
import { findResearchNotebook } from "@/lib/notebook/research-link";
import type { AgentMessage } from "@/types/agent";

const WORKSPACE = "11111111-1111-1111-1111-111111111111";
const DOCUMENT = "22222222-2222-2222-2222-222222222222";
const URL = `https://app.test/workspace/${WORKSPACE}/documents/${DOCUMENT}/notebook/edit`;

const message = (
  id: string,
  blocks: AgentMessage["blocks"],
  from: AgentMessage["from"] = "agent"
): AgentMessage => ({ id, from, blocks });

describe("the notebooks of a conversation", () => {
  it("draws each once, after the last message about it", () => {
    const placed = mapNotebooksByMessage([
      message("a", [{ type: "tool-run", notebookUrl: URL, steps: [] }]),
      message("b", [{ type: "text", text: `It is [here](${URL}).` }]),
    ]);

    expect([...placed.keys()]).toEqual(["b"]);
    expect(placed.get("b")).toEqual([
      { url: URL, workspaceId: WORKSPACE, documentId: DOCUMENT },
    ]);
  });

  it("does not draw a link the person typed", () => {
    const placed = mapNotebooksByMessage([
      message("a", [{ type: "text", text: URL }], "user"),
    ]);

    expect(placed.size).toBe(0);
  });

  it("knows when Sandworm's agent is still in one", () => {
    const messages = [
      message("a", [
        {
          type: "sandworm-run",
          status: "running",
          notebookUrl: URL,
          parts: [],
        },
      ]),
    ];
    const ref = { workspaceId: WORKSPACE, documentId: DOCUMENT };

    expect(isBeingResearched(messages, ref)).toBe(true);
    expect(isBeingResearched([], ref)).toBe(false);
  });
});

describe("the notebook shown as the research", () => {
  const research = "11111111-1111-4111-8111-111111111111";
  const report = "22222222-2222-4222-8222-222222222222";
  const linking = (id: string) => ({
    id,
    from: "agent" as const,
    blocks: [
      {
        type: "text" as const,
        text: `https://sandworm.test/workspace/${research}/documents/${id}`,
      },
    ],
  });

  it("is not the report written after it", () => {
    const messages = [linking(research), linking(report)];

    const shown = findResearchNotebook(messages, [report]);

    expect(shown?.documentId).toBe(research);
  });
});
