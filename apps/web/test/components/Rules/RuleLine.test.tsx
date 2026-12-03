import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RuleLine } from "@/components/Strategy/RuleLines";
import { RULE_KIND, RULE_STATE } from "@/constants/rules";
import type { Rule } from "@/types/rules";

const budget = {
  id: 1,
  kind: RULE_KIND.budget,
  label: "Budget 500 USDC",
  state: RULE_STATE.holds,
  limit: 500,
} as unknown as Rule; // Only what the line reads of a rule

const editing = () => ({
  change: vi.fn(),
  remove: vi.fn(),
  replace: vi.fn(),
});

describe("a rule in words", () => {
  it("can be set and removed on its own line", () => {
    const onRule = editing();
    render(<RuleLine rule={budget} onRule={onRule} />);

    const number = screen.getByRole("textbox");
    fireEvent.change(number, { target: { value: "800" } });
    fireEvent.blur(number);
    fireEvent.click(screen.getByRole("button", { name: /Remove/ }));

    expect(onRule.change).toHaveBeenCalledWith("budget", 800);
    expect(onRule.remove).toHaveBeenCalledWith(1);
  });

  it("is only read when there is nothing to change it with", () => {
    render(<RuleLine rule={budget} />);

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
