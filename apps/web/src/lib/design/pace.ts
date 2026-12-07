import type { DesignStep } from "@/types/design";

// How long the page holds a step before showing the next, so steps that arrive together (the fixed rules send them all at once, and a reload
// replays them) still land one at a time. Words are held by length, so a burst of them reads as typing; each part of the design gets a beat.
const MS_PER_CHARACTER = 12;
const MOST_FOR_WORDS_MS = 240;
const PART_MS = 420;
const PARTS = new Set<DesignStep["type"]>([
  "finding",
  "name",
  "focus",
  "search",
  "stocks",
  "rule",
  "note",
  "fallback",
]);

export function pauseAfter(step: DesignStep) {
  if (step.type === "text")
    return Math.min(step.text.length * MS_PER_CHARACTER, MOST_FOR_WORDS_MS);
  return PARTS.has(step.type) ? PART_MS : 0;
}

export type Sleep = (ms: number, signal: AbortSignal) => Promise<void>;

export const sleep: Sleep = (ms, signal) =>
  new Promise(resolve => {
    if (ms <= 0 || signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), {
      once: true,
    });
  });

/// The steps as they arrive, each held for its beat after it is given. What arrives during a beat waits its turn, so the order never changes.
export async function* paceSteps(
  steps: AsyncIterable<DesignStep>,
  signal: AbortSignal,
  wait: Sleep = sleep
) {
  for await (const step of steps) {
    if (signal.aborted) return;
    yield step;
    await wait(pauseAfter(step), signal);
  }
}
