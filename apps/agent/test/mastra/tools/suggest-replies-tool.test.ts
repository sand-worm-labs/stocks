import { describe, expect, it } from "vitest";

import { instructionsFor } from "../../../src/mastra/instructions/chat";
import {
  cleanSuggestions,
  SUGGEST_TOOL,
} from "../../../src/mastra/tools/suggest-replies-tool";

describe("what is offered under an answer", () => {
  it("is at most four, each said once, with empty ones and paragraphs left out", () => {
    const written = [" a ", "a", "  ", "b", "x".repeat(121), "c", "d", "e"];
    expect(cleanSuggestions(written)).toEqual(["a", "b", "c", "d"]);
  });

  it("is asked of the model by the tool's own name", () => {
    expect(instructionsFor("s1")).toContain(SUGGEST_TOOL);
  });
});
