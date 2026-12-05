import { describeRuleChanges } from "@/features/strategies/rules/rule-changes";
import type { RuleSpec } from "@/features/strategies/rules/spec";

const before: RuleSpec[] = [
  { type: "stop-loss", limit: 0.1 },
  { type: "approval" },
];

describe("what saving the rules changed", () => {
  it("says only what is different", () => {
    const after: RuleSpec[] = [
      { type: "stop-loss", limit: 0.15 },
      { type: "take-profit", limit: 0.3 },
    ];

    expect(describeRuleChanges(before, after)).toEqual([
      "Stop-loss 10% → Stop-loss 15%",
      "added Take profit 30%",
      "removed Ask before buying",
    ]);
  });

  it("says nothing when nothing is different", () => {
    expect(describeRuleChanges(before, [...before])).toEqual([]);
  });

  it("still says so when the change is not in the words of the rule", () => {
    const was: RuleSpec[] = [{ type: "portfolio-stop", limit: 0.2, pause: 63 }];

    expect(
      describeRuleChanges(was, [
        { type: "portfolio-stop", limit: 0.2, pause: 21 },
      ])
    ).toEqual(["changed Portfolio stop 20%"]);
  });
});
