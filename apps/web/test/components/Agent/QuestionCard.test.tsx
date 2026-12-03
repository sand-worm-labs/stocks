import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionCard } from "@/components/Agent/questions/QuestionCard";
import type { Question } from "@/types/agent";

const QUESTIONS: Question[] = [
  {
    id: "budget",
    field: "budget",
    prompt: "How much?",
    input: {
      kind: "money",
      currency: "USDC",
      min: 1,
      suggestions: [100, 500],
    },
  },
  {
    id: "goal",
    field: "goal",
    prompt: "What for?",
    input: {
      kind: "choice",
      options: [
        { value: "Growth", label: "Growth" },
        { value: "Income", label: "Income" },
      ],
      allowsOther: true,
    },
    recommendation: { value: "Growth", reason: "You said profit" },
  },
];

const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), {
    target: { value },
  });

function show(balance?: number, onApply = vi.fn(async () => {})) {
  const onClose = vi.fn();
  render(
    <QuestionCard
      questions={QUESTIONS}
      balance={balance}
      onApply={onApply}
      onClose={onClose}
    />
  );
  return { onApply, onClose };
}

describe("the agent's questions", () => {
  it("saves nothing until the review is applied", async () => {
    const { onApply } = show();
    click("500");
    click("Next");
    // The recommended answer is already picked
    expect(screen.getByRole("radio", { name: /Growth/ })).toHaveProperty(
      "checked",
      true
    );
    click("Review");
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText("500.00 USDC")).toBeTruthy();

    click("Apply");
    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        { questionId: "budget", value: 500 },
        { questionId: "goal", value: "Growth" },
      ])
    );
  });

  it("can't go on with a bad amount, and says why", () => {
    show();
    type("How much?", "0");
    expect(screen.getByRole("alert").textContent).toContain("least");
    expect(button("Next")).toHaveProperty("disabled", true);
  });

  it("allows more than the wallet holds, and says so", () => {
    show(50);
    expect(screen.getByText(/Balance 50/)).toBeTruthy();
    type("How much?", "80");
    expect(screen.getByText(/more than your wallet holds/)).toBeTruthy();
    expect(button("Next")).toHaveProperty("disabled", false);
    click("Max");
    expect(screen.getByRole("textbox", { name: "How much?" })).toHaveProperty(
      "value",
      "50.00"
    );
  });

  it("shows no balance or Max without a wallet", () => {
    show();
    expect(screen.queryByText(/Balance/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Max" })).toBeNull();
  });

  it("leaves a skipped question unset", async () => {
    const { onApply } = show();
    click("Skip");
    click("Skip");
    expect(screen.getAllByText("Skipped, not set")).toHaveLength(2);
    click("Skip all");
    await waitFor(() => expect(onApply).toHaveBeenCalledWith([]));
  });

  it("takes the person's own answer", () => {
    show();
    click("Skip");
    type("Your own answer", "Retire early");
    click("Review");
    expect(screen.getByText("Retire early")).toBeTruthy();
  });

  it("picks by number and closes with Esc", () => {
    const { onClose } = show();
    click("Skip");
    const form = screen.getByRole("form", { name: "Questions from the agent" });
    fireEvent.keyDown(form, { key: "2" });
    expect(screen.getByRole("radio", { name: /Income/ })).toHaveProperty(
      "checked",
      true
    );
    fireEvent.keyDown(form, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps the picks and says why when saving fails", async () => {
    const onApply = vi.fn(async () => {
      throw new Error("Its rules are confirmed");
    });
    show(undefined, onApply);
    click("500");
    click("Next");
    click("Review");
    click("Apply");
    expect(await screen.findByText("Its rules are confirmed")).toBeTruthy();
    expect(screen.getByText("500.00 USDC")).toBeTruthy();
  });
});
