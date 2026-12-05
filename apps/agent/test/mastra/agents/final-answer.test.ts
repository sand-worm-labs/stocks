import { describe, expect, it } from "vitest";

import { CUT_SHORT } from "../../../src/constants";
import { getFinalAnswer } from "../../../src/mastra/agents/final-answer";

const step = (text: string, ...tools: string[]) => ({
  text,
  toolCalls: tools.map(toolName => ({ payload: { toolName } })),
});

describe("what the person reads of a turn", () => {
  it("leaves out the lines said before each step", () => {
    const steps = [
      step("Let me check the rules.", "stocks_get_rules"),
      step("I will add it now.", "stocks_add_rule"),
      step("I added the rule."),
    ];
    expect(getFinalAnswer(steps)).toBe("I added the rule.");
  });

  it("says an answer written twice once, the fuller one", () => {
    const steps = [
      step("Searching.", "web_search"),
      step(
        "Here are the five findings, each with its link.",
        "suggest_replies"
      ),
      step("I added the findings."),
    ];
    expect(getFinalAnswer(steps)).toBe(
      "Here are the five findings, each with its link."
    );
  });

  it("says it didn't finish, never the line before a step, when nothing followed it", () => {
    const steps = [step("I'll add it.", "stocks_add_rule"), step("")];
    expect(getFinalAnswer(steps)).toBe(CUT_SHORT);
  });

  it("is empty when nothing was said", () => {
    expect(getFinalAnswer([step("")])).toBe("");
  });
});
