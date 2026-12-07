import { describe, expect, it } from "vitest";

import { analyzeBrief } from "@/lib/brief/analyze";
import { buildBriefFromPicks } from "@/lib/brief/fromPicks";

describe("an idea from picks", () => {
  it("is read back as including exactly what was picked", () => {
    const one = analyzeBrief(buildBriefFromPicks(["Robotics"]));
    expect(one.fields.include.items.map(item => item.toLowerCase())).toEqual([
      "robotics",
    ]);
    const many = analyzeBrief(
      buildBriefFromPicks(["Robotics", "Tesla", "Apple"])
    );
    expect(many.fields.include.items.map(item => item.toLowerCase())).toEqual([
      "robotics",
      "tesla",
      "apple",
    ]);
    expect(many.status).not.toBe("unreadable");
  });
});
