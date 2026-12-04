import { render, screen } from "@testing-library/react";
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

// Only what is read of a rule here
const reading = (id: number, label: string, state: string, kind = "budget") =>
  ({ rule: { id, label, state, kind }, reading: "" }) as RuleReading;

const show = (readings: RuleReading[]) =>
  render(<ConfirmedRules strategy={{} as Strategy} readings={readings} />);

describe("rules once they are confirmed", () => {
  it("show the rules diagram on the page, with nothing to open", () => {
    show([
      reading(1, "Budget 1,000 USDC", RULE_STATE.holds),
      reading(2, "Stop-loss 20%", RULE_STATE.holds, "stop-loss"),
    ]);

    expect(screen.getByText("1 rule · 1 exit confirmed")).toBeInTheDocument();
    expect(screen.getByText("Diagram of 2")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/can't be met/)).not.toBeInTheDocument();
  });

  it("say on the page when one can't be met", () => {
    show([reading(1, "Max 5% in one stock", RULE_STATE.broken)]);
    expect(screen.getByText(/1 can't be met/)).toBeInTheDocument();
  });
});
