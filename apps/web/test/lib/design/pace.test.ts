import { describe, expect, it } from "vitest";

import { paceSteps, pauseAfter } from "@/lib/design/pace";
import type { DesignStep } from "@/types/design";

async function* arriving(...steps: DesignStep[]) {
  yield* steps;
}

describe("the beat between steps", () => {
  it("gives each part of the design a beat, and the end none", () => {
    expect(pauseAfter({ type: "name", name: "x" })).toBeGreaterThan(0);
    expect(pauseAfter({ type: "done" })).toBe(0);
  });

  it("holds words by their length, up to a limit", () => {
    expect(pauseAfter({ type: "text", text: "hi" })).toBeLessThan(
      pauseAfter({ type: "text", text: "a longer piece" })
    );
    expect(
      pauseAfter({ type: "text", text: "x".repeat(10_000) })
    ).toBeLessThanOrEqual(240);
  });

  it("gives the steps in the order they came, each followed by its beat", async () => {
    const waited: number[] = [];
    const given: string[] = [];
    const steps = arriving({ type: "name", name: "x" }, { type: "done" });
    for await (const step of paceSteps(
      steps,
      new AbortController().signal,
      async ms => void waited.push(ms)
    )) {
      given.push(step.type);
    }
    expect(given).toEqual(["name", "done"]);
    expect(waited).toEqual([pauseAfter({ type: "name", name: "x" }), 0]);
  });

  it("stops when the page goes away", async () => {
    const stop = new AbortController();
    const given: string[] = [];
    for await (const step of paceSteps(
      arriving({ type: "name", name: "x" }, { type: "done" }),
      stop.signal,
      async () => stop.abort()
    )) {
      given.push(step.type);
    }
    expect(given).toEqual(["name"]);
  });
});
