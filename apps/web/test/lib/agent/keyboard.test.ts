import { describe, expect, it } from "vitest";

import { computeKeyboardArea } from "@/lib/agent/keyboard";

describe("the room above the keyboard", () => {
  it("is nothing special with no keyboard up", () => {
    const area = computeKeyboardArea(800, {
      height: 800,
      offsetTop: 0,
      scale: 1,
    });

    expect(area).toBeUndefined();
  });

  it("ignores the browser's own bar coming and going", () => {
    const area = computeKeyboardArea(800, {
      height: 720,
      offsetTop: 0,
      scale: 1,
    });

    expect(area).toBeUndefined();
  });

  it("ends where the keyboard starts", () => {
    const area = computeKeyboardArea(800, {
      height: 460,
      offsetTop: 0,
      scale: 1,
    });

    expect(area).toEqual({ top: 0, bottom: 340 });
  });

  it("follows the page when the browser scrolls it up", () => {
    const area = computeKeyboardArea(800, {
      height: 460,
      offsetTop: 100,
      scale: 1,
    });

    expect(area).toEqual({ top: 100, bottom: 240 });
  });

  it("is left alone while zoomed in", () => {
    const area = computeKeyboardArea(800, {
      height: 400,
      offsetTop: 0,
      scale: 2,
    });

    expect(area).toBeUndefined();
  });
});
