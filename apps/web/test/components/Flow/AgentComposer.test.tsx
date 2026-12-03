import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentComposer } from "@/components/Flow/AgentComposer";
import { RESEARCH_ACTIONS } from "@/constants/research";

vi.mock("@/components/Agent/AgentModelSelect", () => ({
  AgentModelSelect: () => null,
}));
vi.mock("@/hooks/use-typewriter-placeholder", () => ({
  useTypewriterPlaceholder: () => "",
}));

describe("AgentComposer", () => {
  it("asks for what the pressed button says", () => {
    const onSend = vi.fn();
    render(<AgentComposer onSend={onSend} actions={RESEARCH_ACTIONS} />);

    fireEvent.click(screen.getByRole("button", { name: "Backtest in Python" }));

    expect(onSend).toHaveBeenCalledWith(RESEARCH_ACTIONS[1].message);
  });

  it("can't be asked while the agent is answering", () => {
    render(<AgentComposer actions={RESEARCH_ACTIONS} isDisabled />);

    const button = screen.getByRole("button", { name: "Search the web" });

    expect(button).toHaveProperty("disabled", true);
  });
});
