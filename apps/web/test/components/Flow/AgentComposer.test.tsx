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

  it("lets a message be queued while the agent is answering", () => {
    const onSend = vi.fn();
    render(<AgentComposer onSend={onSend} onStop={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "And Oracle?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(onSend).toHaveBeenCalledWith("And Oracle?");
    expect(
      screen.getByRole("button", { name: "Stop generation" })
    ).toBeTruthy();
  });
});
