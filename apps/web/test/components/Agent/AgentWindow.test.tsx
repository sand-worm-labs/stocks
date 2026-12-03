import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AgentHeader } from "@/components/Agent/AgentHeader";
import { AgentWindow } from "@/components/Agent/window/AgentWindow";

const frame = () =>
  document.querySelector<HTMLElement>("[data-agent-window]") as HTMLElement; // the window under test is always drawn

describe("the agent's panel", () => {
  it("pops out and docks again without losing what was typed, and resizes", () => {
    render(
      <AgentWindow>
        <AgentHeader />
        <input aria-label="Message" />
      </AgentWindow>
    );
    const message = screen.getByRole("textbox", { name: "Message" });
    fireEvent.change(message, { target: { value: "half written" } });
    expect(frame().dataset.agentWindow).toBe("docked");

    fireEvent.click(screen.getByRole("button", { name: "Pop the agent out" }));
    expect(frame().dataset.agentWindow).toBe("floating");
    expect(screen.getByRole("textbox", { name: "Message" })).toBe(message);
    expect(message).toHaveProperty("value", "half written");

    const width = parseFloat(frame().style.width);
    const corner = screen.getByRole("separator", {
      name: "Resize the agent window",
    });
    fireEvent.keyDown(corner, { key: "ArrowLeft" });
    expect(parseFloat(frame().style.width)).toBe(width - 24);

    fireEvent.click(
      screen.getByRole("button", { name: "Dock the agent to the side" })
    );
    expect(frame().dataset.agentWindow).toBe("docked");
    expect(frame().style.width).toBe("");
  });
});
