import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { OpenResearchContext } from "@/components/Workspace/OpenResearchContext";
import { useFollowInStudio } from "@/hooks/use-follow-in-studio";
import type { AgentMessage } from "@/types/agent";

const ran = (tool: string, isError = false): AgentMessage => ({
  id: tool,
  from: "agent",
  blocks: [
    {
      type: "tool-run",
      steps: [{ tool, kind: "write", text: tool, isError }],
    },
  ],
});

const following = (first: AgentMessage[]) => {
  const follow = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <OpenResearchContext value={{ open: vi.fn(), follow }}>
      {children}
    </OpenResearchContext>
  );
  const { rerender } = renderHook(
    ({ messages }) => useFollowInStudio(messages, true),
    { wrapper, initialProps: { messages: first } }
  );
  return { follow, say: (messages: AgentMessage[]) => rerender({ messages }) };
};

describe("the studio following the agent", () => {
  it("stays where it is for what the conversation already held", () => {
    const { follow } = following([ran("add_to_research")]);

    expect(follow).not.toHaveBeenCalled();
  });

  it("turns to the research when something is added to it", () => {
    const { follow, say } = following([]);

    say([ran("add_to_research")]);

    expect(follow).toHaveBeenCalledWith("research");
  });

  it("turns to the rules when they are changed", () => {
    const { follow, say } = following([]);

    say([ran("set_focus")]);

    expect(follow).toHaveBeenCalledWith("rules");
  });

  it("stays put for a step that was refused", () => {
    const { follow, say } = following([]);

    say([ran("add_rule", true)]);

    expect(follow).not.toHaveBeenCalled();
  });
});
