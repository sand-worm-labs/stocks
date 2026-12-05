import { describe, expect, it } from "vitest";

import {
  BROWSER_TOOL,
  createBrowserTools,
} from "../../../src/mastra/tools/browser-tool";
import { readConfig } from "../../../src/config";
import { instructionsFor } from "../../../src/mastra/instructions/chat";

const KEYS = { apiKey: "key", projectId: "project" };
const URL_READ = "https://example.com/report";

// The tool as the model calls it, with its page reading stood in for
const readWith = async (read: () => Promise<string>) => {
  const tool = createBrowserTools(KEYS, read)[BROWSER_TOOL];
  return await tool?.execute?.({ url: URL_READ }, {});
};

describe("the browser", () => {
  it("is not there without both the key and the project", () => {
    const config = readConfig({
      OPENROUTER_API_KEY: "k",
      BROWSERBASE_API_KEY: "key",
    });

    expect(config.browser).toBeUndefined();
    expect(createBrowserTools(config.browser)).toEqual({});
  });

  it("gives the page's text", async () => {
    const text = await readWith(() => Promise.resolve("Revenue rose"));

    expect(text).toBe("Revenue rose");
  });

  it("says so when a page can't be read, instead of failing the answer", async () => {
    const text = await readWith(() => Promise.reject(new Error("closed")));

    expect(text).toContain("could not read");
  });

  it("is only mentioned to the model when it is there", () => {
    expect(instructionsFor("s1", true, true)).toContain(BROWSER_TOOL);
    expect(instructionsFor("s1", true)).not.toContain(BROWSER_TOOL);
  });
});
