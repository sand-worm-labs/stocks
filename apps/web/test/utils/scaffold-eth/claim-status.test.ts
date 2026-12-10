import { describe, expect, it } from "vitest";

import {
  computeReadyAt,
  isReady,
  waitText,
} from "@/utils/scaffold-eth/claim-status";

const DAY = 86_400n;

describe("claim status", () => {
  it("is ready at once for an account that never claimed", () => {
    expect(computeReadyAt(0n, DAY)).toBe(0n);
    expect(isReady(0n, 1_000n, DAY)).toBe(true);
  });

  it("is ready a cooldown after the last claim, and not before", () => {
    expect(isReady(1_000n, 1_000n + DAY - 1n, DAY)).toBe(false);
    expect(isReady(1_000n, 1_000n + DAY, DAY)).toBe(true);
  });

  it("says the wait in hours and minutes, rounding up", () => {
    expect(waitText(12_000n)).toBe("3h 20m");
    expect(waitText(61n)).toBe("2m");
    expect(waitText(3_600n)).toBe("1h 0m");
  });
});
