import { describe, expect, it } from "vitest";

import { readToolAnswer } from "../../../src/mastra/mcp/tool-answer";

describe("what a tool answered", () => {
  it("is the words, not the envelope they came in", () => {
    const answer = {
      content: [{ type: "text", text: "Sold." }],
      isError: false,
    };

    expect(readToolAnswer(answer)).toEqual({ text: "Sold.", isError: false });
  });

  it("says when it is a refusal", () => {
    const answer = {
      content: [{ type: "text", text: "No budget" }],
      isError: true,
    };

    expect(readToolAnswer(answer)).toEqual({
      text: "No budget",
      isError: true,
    });
  });

  it("is kept as it is when it is already words", () => {
    expect(readToolAnswer("Done")).toEqual({ text: "Done", isError: false });
  });
});
