import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BlockView } from "@/components/Agent/blocks/registry";
import { ToolRunBlock } from "@/components/Agent/blocks/ToolRunBlock";
import type { AgentBlock, ToolStep } from "@/types/agent";

const step = (
  kind: ToolStep["kind"],
  text: string,
  isError = false
): ToolStep => ({ tool: "t", kind, text, isError });
const block = (
  steps: ToolStep[],
  client?: string
): Extract<AgentBlock, { type: "tool-run" }> => ({
  type: "tool-run",
  client,
  steps,
});

const open = () =>
  fireEvent.click(screen.getByRole("button", { name: /Your agent/ }));

describe("an agent from outside at work, in the strategy's chat", () => {
  it("says whose work it is, and through which agent", () => {
    render(
      <ToolRunBlock
        block={block([step("read", "Read the rules")], "Claude Code")}
      />
    );
    expect(screen.getByLabelText("Your agent at work")).toHaveTextContent(
      "Your agentthrough Claude Code"
    );
  });

  it("shows each step in order, in plain words, with whether it looked, changed something or moved money", () => {
    render(
      <ToolRunBlock
        block={block([
          step("read", "Read the rules"),
          step("write", "Changed the rules: budget $2,000"),
          step("destructive", "Sold NVDAc (50%)"),
        ])}
      />
    );
    open();
    expect(
      screen.getAllByRole("listitem").map(item => item.textContent)
    ).toEqual([
      "Read the rulesLooked",
      "Changed the rules: budget $2,000Changed",
      "Sold NVDAc (50%)Money",
    ]);
  });

  it("says money moved without being opened", () => {
    render(
      <ToolRunBlock block={block([step("destructive", "Sold NVDAc (50%)")])} />
    );
    expect(screen.getByText("Moved money")).toBeInTheDocument();
    expect(screen.queryByText("Sold NVDAc (50%)")).not.toBeInTheDocument();
  });

  it("shows a step the app refused as a refusal, not as something done", () => {
    render(
      <ToolRunBlock
        block={block([
          step("write", "edit rules failed: The rules are locked", true),
        ])}
      />
    );
    expect(
      screen.getByText("edit rules failed: The rules are locked")
    ).toBeInTheDocument();
    expect(screen.queryByText("Changed")).not.toBeInTheDocument();
  });

  it("is drawn by the chat for a message of that kind", () => {
    render(<BlockView block={block([step("read", "Read the rules")])} />);
    open();
    expect(screen.getByText("Read the rules")).toBeInTheDocument();
  });
});
