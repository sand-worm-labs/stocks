import { describe, expect, it } from "vitest";

import {
  AT_REST,
  isStill,
  pressKey,
  type Spin,
  TOP_SPEED,
  turnFor,
} from "@/lib/robot/spin";

const FRAME_MS = 16;

// Types for so long, a key every `everyMs`, and says how fast the colours were going at most
function type(everyMs: number, forMs = 3000) {
  let spin: Spin = AT_REST;
  let fastest = 0;
  for (let at = 0; at < forMs; at += FRAME_MS) {
    if (at % everyMs < FRAME_MS) spin = pressKey(spin);
    spin = turnFor(spin, FRAME_MS);
    fastest = Math.max(fastest, spin.speed);
  }
  return { spin, fastest };
}

describe("the colours round the robot", () => {
  it("turn faster the faster someone types", () => {
    expect(type(125).fastest).toBeGreaterThan(type(500).fastest * 1.5);
  });

  it("never go faster than the top speed", () => {
    expect(type(FRAME_MS).fastest).toBeLessThanOrEqual(TOP_SPEED);
  });

  it("come to a stop soon after the keys do", () => {
    let { spin } = type(100);
    for (let at = 0; at < 5000; at += FRAME_MS) spin = turnFor(spin, FRAME_MS);

    expect(isStill(spin)).toBe(true);
  });
});
