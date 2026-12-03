import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConfirmedRules } from "@/components/Rules/ConfirmedRules";
import { RULE_STATE } from "@/constants/rules";
import type { RuleReading } from "@/lib/rules/readings";
import type { Strategy } from "@/types/strategy";

// The diagram measures the screen, which a test has none of
vi.mock("@/components/Strategy/StrategyCanvas", () => ({
  StrategyCanvas: ({ readings }: { readings: RuleReading[] }) => (
    <p>Diagram of {readings.length}</p>
  ),
}));

// Only what the line reads of a rule
const reading = (id: number, label: string, state: string, kind = "budget") =>
  ({ rule: { id, label, state, kind }, reading: "" }) as RuleReading;

const show = (readings: RuleReading[]) =>
  render(<ConfirmedRules strategy={{} as Strategy} readings={readings} />);

describe("rules once they are confirmed", () => {
  it("are one line on the page, opening the rules diagram", () => {
    show([
      reading(1, "Budget 1,000 USDC", RULE_STATE.holds),
      reading(2, "Stop-loss 20%", RULE_STATE.holds, "stop-loss"),
    ]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const line = screen.getByRole("button", { name: /1 rule · 1 exit confirmed/ });
    expect(line).toHaveTextContent("Budget 1,000 USDC · Stop-loss 20%");
    expect(line).not.toHaveTextContent("can't be met");

    fireEvent.click(line);
    expect(
      screen.getByRole("dialog", { name: "Your rules" })
    ).toHaveTextContent("Diagram of 2");
  });

  it("can be changed there when an editor is given", () => {
    render(
      <ConfirmedRules
        strategy={{} as Strategy}
        readings={[reading(1, "Budget 1,000 USDC", RULE_STATE.holds)]}
        editor={<p>The rule editor</p>}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Edit rules/ }));

    const dialog = screen.getByRole("dialog", { name: "Your rules" });
    expect(dialog).toHaveTextContent("The rule editor");
    expect(dialog).toHaveTextContent("discards this research");
  });

  it("say on the page when one can't be met", () => {
    show([reading(1, "Max 5% in one stock", RULE_STATE.broken)]);
    expect(screen.getByRole("button")).toHaveTextContent("1 can't be met");
  });
});
