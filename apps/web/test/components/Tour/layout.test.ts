import { describe, expect, it } from "vitest";

import { computeSpotlight, place } from "@/components/Tour/layout";
import { GAP, MARGIN, PAD } from "@/constants/components/tour/product-tour";

const view = { width: 1000, height: 800 };
const card = { width: 400, height: 200 };

describe("where the tour card goes", () => {
  it("sits in the middle of the screen when the step points at nothing", () => {
    expect(place(undefined, card, view)).toEqual({
      x: 300,
      y: 300,
      side: "none",
      arrow: 0,
    });
  });

  it("goes under a target when there is room, with the arrow on its top edge", () => {
    const target = { top: 100, left: 450, width: 100, height: 40 };
    const { y, side } = place(target, card, view);

    expect(side).toBe("top");
    expect(y).toBe(target.top + target.height + PAD + GAP);
  });

  it("goes over a target near the bottom of the screen", () => {
    const target = { top: 700, left: 450, width: 100, height: 40 };
    const { y, side } = place(target, card, view);

    expect(side).toBe("bottom");
    expect(y).toBe(target.top - PAD - GAP - card.height);
  });

  it("goes beside a target that fills the height of the screen", () => {
    const target = { top: 0, left: 0, width: 200, height: 800 };
    const { x, side } = place(target, card, view);

    expect(side).toBe("left");
    expect(x).toBe(target.left + target.width + PAD + GAP);
  });

  it("stays inside the screen's margin and keeps the arrow on the card", () => {
    const target = { top: 100, left: 0, width: 20, height: 40 };
    const { x, arrow } = place(target, card, view);

    expect(x).toBe(MARGIN);
    expect(arrow).toBeGreaterThanOrEqual(28);
  });
});

describe("the spotlight", () => {
  it("is the target with air around it", () => {
    expect(
      computeSpotlight({ top: 100, left: 50, width: 80, height: 40 }, view)
    ).toEqual({
      top: 100 - PAD,
      left: 50 - PAD,
      width: 80 + PAD * 2,
      height: 40 + PAD * 2,
    });
  });

  it("is a point at the middle of the screen when there is no target", () => {
    expect(computeSpotlight(undefined, view)).toEqual({
      top: 400,
      left: 500,
      width: 0,
      height: 0,
    });
  });
});
