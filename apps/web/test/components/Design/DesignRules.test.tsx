import { render, screen } from "@testing-library/react";
import { describe, it } from "vitest";

import { DesignRules } from "@/components/Design/DesignRules";
import { RULE_TYPE } from "@/constants/rules";
import { initialDesign } from "@/lib/design/state";

describe("the rules as they are designed", () => {
  it("are grouped as the draft's are, exits apart from limits", () => {
    const rules = [
      { rule: { type: RULE_TYPE.budget, amount: 500 }, label: "Budget" },
      { rule: { type: RULE_TYPE.stopLoss, limit: 0.1 }, label: "Stop loss" },
    ];
    render(
      <DesignRules design={{ ...initialDesign, phase: "designing", rules }} />
    );

    screen.getByRole("button", { name: /Exits/ });
    screen.getByRole("button", { name: /Limits/ });
    screen.getByText(/500 USDC/);
  });
});
