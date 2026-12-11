import { fireEvent, render, screen } from "@testing-library/react";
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

describe("a message of the person's own", () => {
  const show = (edit?: (id: string, text: string) => void) =>
    render(
      <AgentContext value={{ send: vi.fn(), edit }}>
        <AgentMessageView
          message={{
            id: "m1",
            from: "user",
            blocks: [{ type: "text", text: "Buy more" }],
            isEditable: true,
          }}
        />
      </AgentContext>
    );

  it("can be changed and sent again", () => {
    const edit = vi.fn();
    show(edit);

    fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
    const box = screen.getByRole("textbox", { name: "Edit your message" });
    fireEvent.change(box, { target: { value: "  Sell half  " } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(edit).toHaveBeenCalledWith("m1", "Sell half");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("is left as it was when the edit is cancelled", () => {
    const edit = vi.fn();
    show(edit);

    fireEvent.click(screen.getByRole("button", { name: "Edit message" }));
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });

    expect(edit).not.toHaveBeenCalled();
    expect(screen.getByText("Buy more")).toBeTruthy();
  });

  it("has nothing to edit it with while an answer is being written", () => {
    show();

    expect(screen.queryByRole("button")).toBeNull();
  });
});
