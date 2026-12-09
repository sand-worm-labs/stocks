import { describe, expect, it } from "vitest";

import { getLossColor, getLossInk } from "@/lib/brief/loss-tone";

describe("loss tone", () => {
  it("slides from green at no loss to red at a fifth, and stays red past it", () => {
    expect(getLossColor(0)).toContain("hsl(120 ");
    expect(getLossColor(10)).toContain("hsl(60 ");
    expect(getLossColor(20)).toContain("hsl(0 ");
    expect(getLossColor(35)).toContain("hsl(0 ");
  });

  it("takes how light it is from the theme, a different shade for fills and for small text", () => {
    expect(getLossColor(5)).toContain("var(--loss-lightness)");
    expect(getLossInk(5)).toContain("var(--loss-ink-lightness)");
  });
});
