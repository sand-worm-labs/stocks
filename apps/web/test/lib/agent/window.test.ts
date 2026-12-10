import { describe, expect, it } from "vitest";

import {
  clampDockedWidth,
  clampRect,
  FLOATING,
  initialWindow,
  readWindow,
  resizeRect,
} from "@/lib/agent/window";

const screen = { width: 1440, height: 900 };
const rect = { x: 500, y: 100, width: 400, height: 500 };

describe("the agent's window", () => {
  it("is held inside the screen, even after the screen got smaller", () => {
    const small = { width: 1100, height: 600 };
    const held = clampRect({ ...rect, x: 3000, y: -50, height: 900 }, small);
    expect(held).toEqual({ x: 692, y: 8, width: 400, height: 584 });
  });

  it("keeps the opposite side still when a side is dragged", () => {
    const wider = resizeRect(rect, "w", -100, 0, screen);
    expect(wider).toEqual({ ...rect, x: 400, width: 500 });
  });

  it("stops at the smallest size without sliding away", () => {
    const least = resizeRect(rect, "nw", 999, 999, screen);
    expect(least.width).toBe(FLOATING.minWidth);
    expect(least.height).toBe(FLOATING.minHeight);
    expect(least.x + least.width).toBe(rect.x + rect.width);
    expect(least.y + least.height).toBe(rect.y + rect.height);
  });

  it("holds the docked width between its ends, leaving the page room", () => {
    expect(clampDockedWidth(100, screen)).toBe(320);
    expect(clampDockedWidth(2000, screen)).toBe(640);
    expect(clampDockedWidth(600, { width: 1024, height: 768 })).toBe(504);
  });

  it.each([null, "", "nonsense", '{"mode":"sideways","width":400}'])(
    "starts afresh when what was kept is %s",
    stored => {
      expect(readWindow(stored)).toEqual(initialWindow);
    }
  );
});
