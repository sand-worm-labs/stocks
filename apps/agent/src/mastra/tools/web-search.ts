import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import type { Config } from "../../config";
import {
  type Asking,
  type ExaResult,
  readWithExa,
  searchExa,
  searchExaDeeply,
} from "../../lib/exa";
import { connectWebSearch } from "../mcp/decodo-mcp";

// The names Decodo's tools have, so what the agent is told holds whichever one searches
export const SEARCH_TOOL = "web_search";
export const READ_TOOL = "web_scrape_as_markdown";

const NOTHING_FOUND = "Nothing was found. Try other words.";
const UNREADABLE =
  "That page could not be read. Say so, and don't guess what it says.";

// Each result with its address and date, which the agent has to give as the source
function formatResult({ title, url, publishedDate, text }: ExaResult) {
  const date = publishedDate ? publishedDate.slice(0, 10) : "no date given";
  return `## ${title ?? url}\n${url}\nPublished: ${date}\n\n${text ?? ""}`;
}

function formatResults(results: ExaResult[]) {
  if (!results.length) return NOTHING_FOUND;
  return results.map(formatResult).join("\n\n");
}

/// Exa's two searches as the research workflow calls them: each page on its own
export const createExaSearches = (apiKey: string, asking: Asking = {}) => ({
  search: async (query: string) => {
    const results = await searchExa(apiKey, query, asking);
    return results.map(formatResult);
  },
  searchDeeply: async (question: string) => {
    const results = await searchExaDeeply(apiKey, question, asking);
    return results.map(formatResult);
  },
});

export function createExaTools(apiKey: string, call: typeof fetch = fetch) {
  const search = createTool({
    id: SEARCH_TOOL,
    description:
      "Search the web. Gives each page's title, address, date and the start of its text.",
    inputSchema: z.object({ query: z.string().min(1) }),
    execute: async ({ query }) => {
      const results = await searchExa(apiKey, query, { call });
      return formatResults(results);
    },
  });
  const read = createTool({
    id: READ_TOOL,
    description: "Read one web page and get its text.",
    inputSchema: z.object({ url: z.url({ protocol: /^https?$/ }) }),
    execute: async ({ url }) => {
      const [page] = await readWithExa(apiKey, url, { call });
      return page?.text ? formatResult(page) : UNREADABLE;
    },
  });
  return { [SEARCH_TOOL]: search, [READ_TOOL]: read };
}

/// Web search for one message: Exa when it has a key, else Decodo, else none
export async function connectSearch(config: Config, requestId: string) {
  if (!config.exaApiKey)
    return connectWebSearch(config.decodoApiKey, requestId);

  return {
    tools: createExaTools(config.exaApiKey),
    close: () => Promise.resolve(),
  };
}
