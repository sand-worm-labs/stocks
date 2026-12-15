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
import {
  NO_DATE,
  NOTHING_FOUND,
  READ_DESCRIPTION,
  SEARCH_DESCRIPTION,
  UNREADABLE,
} from "../instructions/web-search";
import { connectWebSearch } from "../mcp/decodo-mcp";

// The names Decodo's tools have, so what the agent is told holds whichever one searches
export const SEARCH_TOOL = "web_search";
export const READ_TOOL = "web_scrape_as_markdown";

// Each result with its address and date, which the agent has to give as the source
function formatResult({ title, url, publishedDate, text }: ExaResult) {
  const date = publishedDate ? publishedDate.slice(0, 10) : NO_DATE;
  return `## ${title ?? url}\n${url}\nPublished: ${date}\n\n${text ?? ""}`;
}

function formatResults(results: ExaResult[]) {
  if (!results.length) return NOTHING_FOUND;
  return results.map(formatResult).join("\n\n");
}

/// Exa's two searches and its reader as research calls them: each page on its own
export const createExaSearches = (apiKey: string, asking: Asking = {}) => ({
  search: async (query: string) => {
    const results = await searchExa(apiKey, query, asking);
    return results.map(formatResult);
  },
  searchDeeply: async (question: string) => {
    const results = await searchExaDeeply(apiKey, question, asking);
    return results.map(formatResult);
  },
  read: async (url: string) => {
    const [page] = await readWithExa(apiKey, url, asking);
    if (!page?.text) throw new Error(UNREADABLE);
    return formatResult(page);
  },
});

export function createExaTools(apiKey: string, call: typeof fetch = fetch) {
  const search = createTool({
    id: SEARCH_TOOL,
    description: SEARCH_DESCRIPTION,
    inputSchema: z.object({ query: z.string().min(1) }),
    execute: async ({ query }) => {
      const results = await searchExa(apiKey, query, { call });
      return formatResults(results);
    },
  });
  const read = createTool({
    id: READ_TOOL,
    description: READ_DESCRIPTION,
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
