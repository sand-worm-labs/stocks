import { describe, expect, it, vi } from "vitest";

import { MAX_RESEARCHER_PAGE_CHARS } from "../../../src/constants";
import {
  researcherTools,
  type WebReading,
} from "../../../src/mastra/agents/researcher";

type Run = { execute: (input: unknown, context: unknown) => Promise<unknown> };

const PAGE = "## NVIDIA results\nhttps://nvidia.test\nRevenue rose";

function toolsWith(web: Partial<WebReading> = {}) {
  const search = vi.fn(async () => [PAGE]);
  const tools = researcherTools({ search, ...web });
  return tools as Record<string, Run>;
}

describe("a researcher's tools", () => {
  it("shows what a search found", async () => {
    const tools = toolsWith();

    const shown = await tools.search?.execute({ query: "NVIDIA" }, {});

    expect(shown).toBe(PAGE);
  });

  it("shows only the start of a long page", async () => {
    const long = `## Filing\nhttps://sec.test\n${"x".repeat(20_000)}`;
    const tools = toolsWith({ read: async () => long });

    const shown = await tools.read?.execute({ url: "https://sec.test" }, {});

    expect(String(shown)).toHaveLength(MAX_RESEARCHER_PAGE_CHARS);
  });

  it("has only a search when the web search has nothing more", () => {
    const tools = toolsWith();

    expect(Object.keys(tools)).toEqual(["search"]);
  });

  it("has a reader and a deep search when the web search has them", () => {
    const tools = toolsWith({
      read: async () => PAGE,
      searchDeeply: async () => [PAGE],
    });

    expect(Object.keys(tools)).toEqual(["search", "read", "deep_search"]);
  });
});
