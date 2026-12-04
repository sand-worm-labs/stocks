import { describe, expect, it, vi } from "vitest";

import {
  type ResearchSteps,
  runResearch,
} from "../../../src/mastra/workflows/research-workflow";

const MISSING = { isSufficient: false, gaps: ["this year's revenue"] };
const ENOUGH = { isSufficient: true, gaps: [] };

function stepsWith(overrides: Partial<ResearchSteps> = {}) {
  let planned = 0;
  return {
    plan: vi.fn(async () => [`query ${(planned += 1)}`]),
    search: vi.fn(async (query: string) => `found for ${query}`),
    judge: vi.fn(async () => ENOUGH),
    searchUntil: Date.now() + 60_000,
    requestId: "r1",
    ...overrides,
  };
}

describe("researching a question", () => {
  it("searches again for what is missing, then stops", async () => {
    const judge = vi
      .fn()
      .mockResolvedValueOnce(MISSING)
      .mockResolvedValueOnce(ENOUGH);
    const steps = stepsWith({ judge });

    const { pages, gaps } = await runResearch(steps, "How is NVIDIA?");

    expect(pages).toEqual(["found for query 1", "found for query 2"]);
    expect(gaps).toEqual([]);
    expect(steps.plan).toHaveBeenLastCalledWith(
      "How is NVIDIA?",
      ["this year's revenue"],
      ["query 1"]
    );
  });

  it("gives up after three rounds, saying what is missing", async () => {
    const steps = stepsWith({ judge: vi.fn(async () => MISSING) });

    const { gaps } = await runResearch(steps, "How is NVIDIA?");

    expect(steps.judge).toHaveBeenCalledTimes(3);
    expect(gaps).toEqual(["this year's revenue"]);
  });

  it("searches deeply once, in the first round only", async () => {
    const searchDeeply = vi.fn(async () => "found deeply");
    const steps = stepsWith({
      searchDeeply,
      judge: vi.fn(async () => MISSING),
    });

    await runResearch(steps, "How is NVIDIA?");

    expect(searchDeeply).toHaveBeenCalledTimes(1);
  });

  it("starts no new round when time is short", async () => {
    const steps = stepsWith({
      judge: vi.fn(async () => MISSING),
      searchUntil: Date.now() - 1,
    });

    await runResearch(steps, "How is NVIDIA?");

    expect(steps.judge).toHaveBeenCalledTimes(1);
  });

  it("goes on when the model can't plan or judge", async () => {
    const steps = stepsWith({
      plan: vi.fn(async () => {
        throw new Error("No model");
      }),
      judge: vi.fn(async () => {
        throw new Error("No model");
      }),
    });

    const { pages } = await runResearch(steps, "How is NVIDIA?");

    expect(pages).toEqual(["found for How is NVIDIA?"]);
  });
});
