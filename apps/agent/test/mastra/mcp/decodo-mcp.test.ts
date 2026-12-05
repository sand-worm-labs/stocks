import { describe, expect, it } from "vitest";

import { instructionsFor } from "../../../src/mastra/instructions/chat";
import {
  connectWebSearch,
  pickReadingTools,
} from "../../../src/mastra/mcp/decodo-mcp";

describe("web search", () => {
  it("gives only the tools that search and read", () => {
    const given = pickReadingTools({
      web_search: 1,
      web_scrape_as_markdown: 2,
      web_scraping_browser_click: 3,
    });

    expect(Object.keys(given)).toEqual([
      "web_search",
      "web_scrape_as_markdown",
    ]);
  });

  it("is not there without a key", async () => {
    const web = await connectWebSearch(undefined, "r1");

    expect(web.tools).toEqual({});
  });

  it("comes with today's date, so new pages are not taken for mistakes", () => {
    const today = new Date().toISOString().slice(0, 10);

    expect(instructionsFor("s1", true)).toContain(`Today is ${today}`);
  });

  it("is only offered by the agent when it is there", () => {
    expect(instructionsFor("s1", true)).toContain("web_search");
    expect(instructionsFor("s1")).toContain("can't search the web");
  });
});
