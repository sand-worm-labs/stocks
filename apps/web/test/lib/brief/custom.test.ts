import { describe, expect, it } from "vitest";

import { readCustomHorizon } from "@/lib/brief/customHorizon";
import { parseBrief } from "@/lib/brief/parse";
import { applyChange } from "@/lib/brief/patch";
import type { BriefChange } from "@/types/brief";

const READY = "Grow 500 USDC with robotics over 3+ years. I'd panic at −20%.";

const change = (text: string, edit: BriefChange) =>
  applyChange(text, parseBrief(text), edit);

describe("goals", () => {
  it("reads the one goal a sentence implies", () => {
    expect(parseBrief(READY).goals).toEqual(["Growth"]);
  });

  it("writes several goals, and their own, as one clause that is read back", () => {
    const written = change(READY, {
      field: "goals",
      items: ["Growth", "Income", "buy the dip"],
    });

    expect(written).toContain("Goal: Growth, Income and buy the dip.");
    expect(parseBrief(written).goals).toEqual([
      "Growth",
      "Income",
      "buy the dip",
    ]);
  });

  it("edits the clause in place and takes it out when nothing is left", () => {
    const written = change(READY, {
      field: "goals",
      items: ["Income", "buy the dip"],
    });
    const edited = change(written, { field: "goals", items: ["Income"] });
    const cleared = change(edited, { field: "goals", items: [] });

    expect(parseBrief(edited).goals).toEqual(["Income"]);
    expect(edited.match(/Goal:/g)).toHaveLength(1);
    expect(cleared).not.toContain("Goal:");
  });

  it("replaces the written list when one preset is picked", () => {
    const written = change(READY, {
      field: "goals",
      items: ["Income", "buy the dip"],
    });

    expect(
      parseBrief(change(written, { field: "goal", value: "Growth" })).goals
    ).toEqual(["Growth"]);
  });
});

describe("a horizon of their own", () => {
  it("is written as a number and a unit, and read back", () => {
    const written = change(READY, {
      field: "horizon-custom",
      amount: 1,
      unit: "week",
    });

    expect(written).toContain("1 week");
    expect(parseBrief(written).horizon?.phrase).toBe("1 week");
    expect(readCustomHorizon("2 weeks")).toEqual({ amount: 2, unit: "week" });
  });

  it("is not mistaken for a preset", () => {
    expect(readCustomHorizon("6 months")).toBeUndefined();
    expect(readCustomHorizon("3+ years")).toBeUndefined();
    expect(readCustomHorizon("long term")).toBeUndefined();
  });
});
