import { describe, expect, it } from "vitest";

import {
  buildRequestContext,
  buildMessages,
  type Run,
} from "../../../src/mastra/agents/stocks-agent";
import { instructionsFor } from "../../../src/mastra/instructions/chat";

const run: Run = {
  requestId: "r1",
  token: "t",
  ownerId: "owner-1",
  strategyId: "s1",
  model: "anthropic/claude-sonnet-4.5",
  sandwormToken: "sandworm-token",
  message: "And now?",
  earlier: [
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
  ],
};

describe("what the model reads", () => {
  it("is what was said before, in order, then the message to answer", () => {
    expect(
      buildMessages(run).map(({ role, content }) => [role, content])
    ).toEqual([
      ["user", "hi"],
      ["assistant", "hello"],
      ["user", "And now?"],
    ]);
  });

  it("is run for the person and the chat it belongs to", () => {
    const context = buildRequestContext(run);
    expect(context.get("ownerId")).toBe("owner-1");
    expect(context.get("strategyId")).toBe("s1");
  });
});

describe("what the agent is told", () => {
  it("is which strategy the chat is about, so every tool can be given it", () => {
    const told = instructionsFor("us-tech-utef");
    expect(told).toContain('strategy with id "us-tech-utef"');
    expect(told).toContain("strategyId");
  });
});
