import { describe, expect, it } from "vitest";

import { researchInstructions } from "../../../src/mastra/instructions/research";

const told = researchInstructions(true, false).join(" ");

describe("what the agent is told about research", () => {
  it("researches every company as deeply as the stock button asks", () => {
    expect(told).toContain("however it is asked and however short");
    expect(told).toContain("what the company does, why it fits this strategy");
    expect(told).toContain("its latest news with each item's date");
    expect(told).toContain("what could go wrong");
  });

  it("keeps any answer with a link in the research notebook", () => {
    expect(told).toContain("Whenever your answer gives a link to a page");
    expect(told).toContain("call add_to_research before your closing words");
    expect(told).not.toContain("no add_to_research");
  });
});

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

describe("what the agent is told about versions", () => {
  it("keeps every version's work and every source", () => {
    expect(told).toContain("every earlier version keeps all of its work");
    expect(told).toContain(
      "Never delete or rewrite a cell of an earlier version's notebook or of the Sources notebook"
    );
    expect(told).toContain("search afresh only for the stocks that are new");
  });
});
