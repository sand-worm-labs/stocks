import { describe, expect, it } from "vitest";

import { changedPart } from "@/lib/brief/changed-part";

describe("what a rewrite of the brief changed", () => {
  const before =
    "Grow 500 USDC with robotics. I'd panic at −2%. Ask before buying.";

  it("is the whole figure that moved, not a piece of it", () => {
    expect(changedPart(before, before.replace("−2%", "−10%"))).toBe("−10%");
  });

  it("leaves out the word beside the figure when there is no space between them", () => {
    expect(changedPart("I'd panic at−2%.", "I'd panic at−10%.")).toBe("−10%");
  });

  it("is nothing when the words are the same", () => {
    expect(changedPart(before, before)).toBe("");
  });

  it("is the new words when a rewrite is of something else", () => {
    expect(
      changedPart(
        "Turn 100 into 10000 in a month",
        "Grow 100 USDC over 3+ years"
      )
    ).toContain("3+ years");
  });
});
