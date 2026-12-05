import { describe, expect, it } from "vitest";

import { MAX_FINDINGS } from "../../../src/constants";
import { designInstructions } from "../../../src/mastra/instructions/design";
import type { DesignEvent } from "../../../src/mastra/tools/design-events";
import { createDesignTools } from "../../../src/mastra/tools/design-tools";

describe("research before the design", () => {
  it("shows each finding with its link, and only so many", async () => {
    const events: DesignEvent[] = [];
    const { add_finding } = createDesignTools(
      event => events.push(event),
      async () => []
    );
    const finding = { text: "Robots are selling.", url: "https://a.example/b" };

    for (let count = 0; count <= MAX_FINDINGS; count += 1)
      await add_finding.execute?.(finding, {});

    expect(events).toHaveLength(MAX_FINDINGS);
    expect(events[0]).toEqual({ type: "finding", ...finding });
  });

  it("is asked for only when the web can be searched", () => {
    expect(designInstructions(true)).toContain("Research before you design");
    expect(designInstructions(false)).toContain("skip the research");
  });
});
