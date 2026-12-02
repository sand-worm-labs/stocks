import { describe, expect, it } from "vitest";

import { contextOf, messagesOf, type Run } from "../src/chat";

const run: Run = {
  requestId: "r1",
  ownerId: "owner-1",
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
    expect(messagesOf(run).map(({ role, content }) => [role, content])).toEqual(
      [
        ["user", "hi"],
        ["assistant", "hello"],
        ["user", "And now?"],
      ]
    );
  });

  it("is run for the person and the chat it belongs to", () => {
    const context = contextOf(run);
    expect(context.get("ownerId")).toBe("owner-1");
  });
});
