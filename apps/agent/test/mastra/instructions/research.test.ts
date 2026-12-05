import { describe, expect, it } from "vitest";

import { researchInstructions } from "../../../src/mastra/instructions/research";

const told = researchInstructions(true, false).join(" ");

describe("what the agent is told about reports", () => {
  it("writes one by itself once the rules are reasonable", () => {
    expect(told).toContain("Write the report without being asked");
    expect(told).toContain("can't be bought on Base doesn't stop that");
  });

  it("writes none when the research is not solid", () => {
    expect(told).toContain("write no report: say what is missing");
  });

  it("keeps the steps in order", () => {
    expect(told).toContain("rules, report, research, backtest, then buying");
    expect(told).not.toContain("once rules are written or changed");
  });
});
