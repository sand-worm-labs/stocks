import { describe, expect, it } from "vitest";

import { delegationFor } from "../../../src/mastra/agents/research-team";
import { createTokenBudget } from "../../../src/mastra/token-budget";

type Start = () => { proceed: boolean; rejectionReason?: string };
type Complete = (context: {
  success: boolean;
  result?: { text?: string };
}) => { resultText?: string } | undefined;

function delegationWith(spent: number) {
  const budget = createTokenBudget(10);
  budget.limits.onStepFinish({ usage: { totalTokens: spent } });
  const delegation = delegationFor(budget);
  return {
    start: delegation.onDelegationStart as unknown as Start,
    complete: delegation.onDelegationComplete as unknown as Complete,
    filter: delegation.messageFilter!,
  };
}

describe("handing work to a sub-agent", () => {
  it("goes ahead while there are tokens, keeping the sub-agent's own steps and instructions", () => {
    const { start } = delegationWith(5);

    expect(start()).toEqual({
      proceed: true,
      modifiedMaxSteps: 0,
      modifiedInstructions: "",
    });
  });

  it("is refused once the tokens are spent, saying why", () => {
    const { start } = delegationWith(10);

    const started = start();

    expect(started.proceed).toBe(false);
    expect(started.rejectionReason).toContain("has used its tokens");
  });

  it("sends none of the conversation", () => {
    const { filter } = delegationWith(0);

    const sent = filter({
      messages: [{ role: "user", content: "Hi" }],
    } as never);

    expect(sent).toEqual([]);
  });

  it("says so when a sub-agent hands back nothing", () => {
    const { complete } = delegationWith(0);

    expect(complete({ success: true, result: { text: " " } })).toEqual({
      resultText: expect.stringContaining("handed back nothing"),
    });
    expect(
      complete({ success: true, result: { text: "Notes" } })
    ).toBeUndefined();
  });
});
