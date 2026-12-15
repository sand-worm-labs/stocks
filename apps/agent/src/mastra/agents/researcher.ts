import type { ToolsInput } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import { MAX_RESEARCHER_PAGE_CHARS } from "../../constants";
import {
  RESEARCHER,
  RESEARCHER_DESCRIPTION,
  RESEARCHER_INSTRUCTIONS,
} from "../instructions/research-team";
import {
  NOTHING_FOUND,
  READ_DESCRIPTION,
  SEARCH_DESCRIPTION,
} from "../instructions/web-search";
import type { TokenBudget } from "../token-budget";
import type { Asking } from "./ask-for-object";
import { createSubAgent, onLegworkModel } from "./sub-agent";

// The pages one search found, best first, each "## title\naddress\n..."
export type Search = (query: string) => Promise<string[]>;
// One page by its address, its title and address first as a search's pages have them
export type Read = (url: string) => Promise<string>;
// How a researcher reaches the web. A deep search is slower and finds more; only Exa has one.
export type WebReading = { search: Search; read?: Read; searchDeeply?: Search };

const DEEP_SEARCH_DESCRIPTION =
  "A slower search that finds more. Use it once, when plain searches come back thin.";

// The start of what was found, so one long page can't fill the researcher's context
const shownOf = (text: string) =>
  text.slice(0, MAX_RESEARCHER_PAGE_CHARS) || NOTHING_FOUND;

function searchToolFor(id: string, description: string, search: Search) {
  return createTool({
    id,
    description,
    inputSchema: z.object({ query: z.string().min(1) }),
    execute: async ({ query }) => {
      const found = await search(query);
      return shownOf(found.join("\n\n"));
    },
  });
}

function readToolFor(read: Read) {
  return createTool({
    id: "read",
    description: READ_DESCRIPTION,
    inputSchema: z.object({ url: z.url({ protocol: /^https?$/ }) }),
    execute: async ({ url }) => {
      const page = await read(url);
      return shownOf(page);
    },
  });
}

/// A researcher's tools: a search, and a reader and a deep search when the web search has them
export function researcherTools(web: WebReading): ToolsInput {
  const { search, read, searchDeeply } = web;
  const tools: ToolsInput = {
    search: searchToolFor("search", SEARCH_DESCRIPTION, search),
  };
  if (read) tools.read = readToolFor(read);
  if (searchDeeply) {
    const deep = "deep_search";
    tools[deep] = searchToolFor(deep, DEEP_SEARCH_DESCRIPTION, searchDeeply);
  }
  return tools;
}

const ROLE = {
  name: RESEARCHER,
  description: RESEARCHER_DESCRIPTION,
  instructions: RESEARCHER_INSTRUCTIONS,
};

/// A researcher sub-agent on the legwork model. The lead runs as many at once as it hands parts to in one step.
export const createResearcher = (
  asking: Asking,
  web: WebReading,
  budget: TokenBudget
) => createSubAgent(onLegworkModel(asking), ROLE, budget, researcherTools(web));
