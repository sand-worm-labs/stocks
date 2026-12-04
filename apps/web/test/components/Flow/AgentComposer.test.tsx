import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentComposer } from "@/components/Flow/AgentComposer";

vi.mock("@/components/Agent/AgentModelSelect", () => ({
  AgentModelSelect: () => null,
}));

describe("AgentComposer", () => {
  it("has a stop button in place of send while the agent is answering", () => {
    const onStop = vi.fn();
    render(<AgentComposer onStop={onStop} isDisabled />);

    fireEvent.click(screen.getByRole("button", { name: "Stop generation" }));

    expect(onStop).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });
});
