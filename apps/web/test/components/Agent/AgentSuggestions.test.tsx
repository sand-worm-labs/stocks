import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgentSuggestions } from "@/components/Agent/AgentSuggestions";
import { RESEARCH_ACTIONS } from "@/constants/research";

describe("AgentSuggestions", () => {
  it("offers what this step can ask for while nothing else is suggested", () => {
    const onPick = vi.fn();
    render(
      <AgentSuggestions
        suggestions={[]}
        actions={RESEARCH_ACTIONS}
        onPick={onPick}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Backtest in Python" }));

    expect(onPick).toHaveBeenCalledWith(RESEARCH_ACTIONS[1].message);
  });

  it("shows no more than three, and the suggested ones before the standing ones", () => {
    render(
      <AgentSuggestions
        suggestions={["One", "Two", "Three", "Four"]}
        actions={RESEARCH_ACTIONS}
        onPick={vi.fn()}
      />
    );

    const shown = screen.getAllByRole("button").map(card => card.textContent);

    expect(shown).toEqual(["One", "Two", "Three"]);
  });
});
