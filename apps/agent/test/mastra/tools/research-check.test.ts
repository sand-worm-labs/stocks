import { describe, expect, it, vi } from "vitest";

import {
  recordingReads,
  researchCheck,
} from "../../../src/mastra/tools/research-check";

const MISSING = { isSufficient: false, gaps: ["this year's revenue"] };

function checkOf(
  judge = vi.fn().mockResolvedValue(MISSING),
  reads = ["a page"],
  searchUntil = Date.now() + 60_000
) {
  const check = researchCheck({ reads, judge, searchUntil, requestId: "r1" });
  return { check, judge };
}

describe("checking research", () => {
  it("asks for a search before there is anything to judge", async () => {
    const { check, judge } = checkOf(undefined, []);

    expect(await check("How is NVIDIA?")).toContain("Search first");
    expect(judge).not.toHaveBeenCalled();
  });

  it("names what is missing, and stops searching at the third round", async () => {
    const { check } = checkOf();

    const first = await check("How is NVIDIA?");
    await check("How is NVIDIA?");
    const third = await check("How is NVIDIA?");

    expect(first).toContain("Search for each");
    expect(first).toContain("this year's revenue");
    expect(third).toContain("No more searching");
  });

  it("says to write once what was found is enough", async () => {
    const enough = vi.fn().mockResolvedValue({ isSufficient: true, gaps: [] });
    const { check } = checkOf(enough);

    expect(await check("How is NVIDIA?")).toContain("Write the answer now");
  });

  it("stops searching when time is short, without judging", async () => {
    const { check, judge } = checkOf(undefined, ["a page"], Date.now() - 1);

    expect(await check("How is NVIDIA?")).toContain("No more searching");
    expect(judge).not.toHaveBeenCalled();
  });

  it("lets the answer be written when it can't be judged", async () => {
    const broken = vi.fn().mockRejectedValue(new Error("No model"));
    const { check } = checkOf(broken);

    expect(await check("How is NVIDIA?")).toContain("couldn't be checked");
  });
});

describe("what the web tools answered", () => {
  it("is kept for the check, and still given to the agent", async () => {
    const reads: string[] = [];
    const answer = { content: [{ type: "text", text: "Orders rose." }] };
    const tools = recordingReads(
      { web_search: { execute: async () => answer } },
      reads
    );
    const search = tools.web_search as {
      execute: (input: unknown) => Promise<unknown>;
    };

    expect(await search.execute({ query: "orders" })).toBe(answer);
    expect(reads).toEqual(['web_search {"query":"orders"}\nOrders rose.']);
  });
});
