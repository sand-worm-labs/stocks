import { describe, expect, it } from "vitest";

import {
  createInitialDrafts,
  openCard,
  readDraft,
} from "@/lib/agent/questions";
import type { AgentMessage, Question } from "@/types/agent";

const budget: Question = {
  id: "budget",
  field: "budget",
  prompt: "How much?",
  input: { kind: "money", currency: "USDC", min: 1, suggestions: [] },
  recommendation: { value: 500 },
};
const stop: Question = {
  id: "portfolio-stop",
  field: "portfolio-stop",
  prompt: "How far can it fall?",
  input: { kind: "percent", min: 0.01, max: 1, suggestions: [] },
  recommendation: { value: 0.2 },
};

describe("what a draft gives", () => {
  it.each([
    ["500", 500],
    ["1,500.5", 1500.5],
    ["10.999", 11],
  ])("reads the amount %s", (text, value) => {
    expect(readDraft(budget, text)).toEqual({ value });
  });

  it.each(["", "0", "-5", "5k", "abc"])("refuses the amount %s", text => {
    expect(readDraft(budget, text)).toHaveProperty("error");
  });

  it("reads a percentage as a fraction", () => {
    expect(readDraft(stop, "12.5")).toEqual({ value: 0.125 });
    expect(readDraft(stop, "101")).toHaveProperty("error");
    expect(readDraft(stop, "0")).toHaveProperty("error");
  });

  it("fills in a recommendation, but never an amount of money", () => {
    expect(createInitialDrafts([budget, stop])).toEqual({
      budget: undefined,
      "portfolio-stop": "20",
    });
  });

  it("opens only the newest card still waiting", () => {
    const card = (id: string, status: "open" | "answered"): AgentMessage => ({
      id,
      from: "agent",
      blocks: [{ type: "questions", id, items: [], status }],
    });
    const messages = [card("a", "open"), card("b", "answered")];
    expect(openCard(messages)?.id).toBe("a");
    expect(openCard([card("b", "answered")])).toBeUndefined();
  });
});
