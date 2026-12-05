import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentContext } from "@/components/Agent/AgentContext";
import { AgentMessageView } from "@/components/Agent/AgentMessageView";

describe("a message that says something went wrong", () => {
  it("is shown, with nothing to keep in the research or copy", () => {
    render(
      <AgentContext value={{ send: vi.fn(), addToResearch: vi.fn() }}>
        <AgentMessageView
          message={{
            id: "error-1",
            from: "agent",
            blocks: [{ type: "error", text: "I couldn't answer that." }],
          }}
        />
      </AgentContext>
    );

    expect(screen.getByText("I couldn't answer that.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
