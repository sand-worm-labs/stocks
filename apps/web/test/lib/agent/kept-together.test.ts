import { describe, expect, it } from "vitest";

import { findKeptAnswers, withKeptTogether } from "@/lib/agent/thread";
import type { AgentMessage } from "@/types/agent";

const ran = (id: string, tool: string): AgentMessage => ({
  id,
  from: "agent",
  blocks: [
    {
      type: "tool-run",
      steps: [{ tool, kind: "write", text: id, isError: false }],
    },
  ],
});

const stepsOf = ({ blocks }: AgentMessage) =>
  blocks.flatMap(block =>
    block.type === "tool-run" ? block.steps.map(step => step.text) : []
  );

describe("things kept in the research one after another", () => {
  it("are one message, under the first one's id", () => {
    const shown = withKeptTogether([
      ran("a", "add_to_research"),
      ran("b", "add_to_research"),
      ran("c", "add_to_research"),
    ]);

    expect(shown.map(({ id }) => id)).toEqual(["a"]);
    expect(stepsOf(shown[0]!)).toEqual(["a", "b", "c"]);
  });

  it("stay apart when something else happened between them", () => {
    const shown = withKeptTogether([
      ran("a", "add_to_research"),
      ran("b", "set_focus"),
      ran("c", "add_to_research"),
    ]);

    expect(shown.map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });
});

const said = (id: string, from: "user" | "agent"): AgentMessage => ({
  id,
  from,
  blocks: [{ type: "text", text: id }],
});

describe("answers already in the research", () => {
  it("are the ones the agent kept something for", () => {
    const kept = findKeptAnswers([
      said("ask", "user"),
      ran("cell", "add_cell"),
      said("research", "agent"),
      said("question", "user"),
      said("reply", "agent"),
    ]);

    expect([...kept]).toEqual(["research"]);
  });
});
