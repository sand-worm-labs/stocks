import { describe, expect, it } from "vitest";

import { applyDesignStep, initialDesign } from "@/lib/design/state";
import type { DesignStep } from "@/types/design";

const play = (...steps: DesignStep[]) =>
  steps.reduce(applyDesignStep, initialDesign);

describe("a design being drawn", () => {
  it("starts blank", () => {
    expect(initialDesign).toMatchObject({
      phase: "starting",
      said: "",
      rules: [],
      actions: [],
    });
  });

  it("builds up one step at a time, and lists each part the AI made", () => {
    const design = play(
      { type: "text", text: "Reading " },
      { type: "text", text: "your idea." },
      { type: "name", name: "Food on the table" },
      {
        type: "rule",
        rule: { type: "budget", amount: 500 },
        label: "Budget 500 USDC",
      }
    );
    expect(design.phase).toBe("designing");
    expect(design.said).toBe("Reading your idea.");
    expect(design.name).toBe("Food on the table");
    expect(design.rules).toEqual([
      { rule: { type: "budget", amount: 500 }, label: "Budget 500 USDC" },
    ]);
    expect(design.actions.map(({ text }) => text)).toEqual([
      "Named it “Food on the table”",
      "Added a rule: Budget 500 USDC",
    ]);
  });

  it("is done at the end, and changes no more after it", () => {
    const design = play({ type: "done" }, { type: "name", name: "Late" });
    expect(design.phase).toBe("done");
    expect(design.name).toBeUndefined();
  });

  it("says why it failed", () => {
    expect(play({ type: "error", message: "No model" })).toMatchObject({
      phase: "failed",
      error: "No model",
    });
  });

  it("says when the rules were read from the idea instead", () => {
    expect(
      play({ type: "fallback", reason: "Your AI isn't connected" }).fallback
    ).toEqual({ reason: "Your AI isn't connected" });
  });

  it("offers to reconnect Sandworm when that is what stopped the AI", () => {
    const design = play({
      type: "fallback",
      reason: "Sandworm needs reconnecting",
      fix: "connect-sandworm",
    });
    expect(design.fallback?.fix).toBe("connect-sandworm");
    expect(design.actions.at(-1)?.fix).toBe("connect-sandworm");
  });

  it("lists each search of Base, and shows the stocks the AI chose", () => {
    const design = play(
      { type: "search", query: "social media", found: 2 },
      {
        type: "stocks",
        symbols: ["METAc", "RDDTc"],
        reason: "Social media companies",
      }
    );
    expect(design.stocks).toEqual({
      symbols: ["METAc", "RDDTc"],
      reason: "Social media companies",
    });
    expect(design.actions.map(({ text }) => text)).toEqual([
      "Searched Base for social media: 2 found",
      "Chose METAc, RDDTc",
    ]);
  });

  it("lists each step as the chat keeps it, so the card is the same afterwards", () => {
    const design = play(
      { type: "search", query: "oil", found: 0 },
      { type: "fallback", reason: "Your AI isn't connected" }
    );
    expect(design.actions).toMatchObject([
      { tool: "search", kind: "read", isError: false },
      { tool: "fallback", kind: "write", isError: true },
    ]);
  });

  it("says plainly when nothing on Base fits", () => {
    const design = play({ type: "stocks", symbols: [], reason: "" });
    expect(design.actions.map(({ text }) => text)).toEqual([
      "Found nothing on Base that fits",
    ]);
  });
});
