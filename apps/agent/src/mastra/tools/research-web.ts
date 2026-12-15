import type { Config } from "../../config";
import {
  NO_READER,
  NO_SEARCH,
  READ_FAILED,
  SEARCH_FAILED,
} from "../instructions/research-web";
import type { Read, Search, WebReading } from "../agents/researcher";
import { readToolAnswer } from "../mcp/tool-answer";
import { createExaSearches, READ_TOOL, SEARCH_TOOL } from "./web-search";
import type { Executable } from "./with-execute";

// Web search's tools by name, none when there is no search
export type WebTools = Record<string, object>;

/// A web search tool that answers in text (Decodo's), as a researcher calls it
export function searchWith(tool: object): Search {
  const { execute } = tool as Executable;
  return async query => {
    if (!execute) throw new Error(NO_SEARCH);
    const answered = await execute({ query } as never, {} as never);
    const { text, isError } = readToolAnswer(answered);
    if (isError) throw new Error(SEARCH_FAILED);
    return [`Searched: ${query}\n${text}`];
  };
}

/// A page reader that answers in text (Decodo's), as a researcher calls it. The address is put first, as a search's pages have it.
export function readWith(tool: object): Read {
  const { execute } = tool as Executable;
  return async url => {
    if (!execute) throw new Error(NO_READER);
    const answered = await execute({ url } as never, {} as never);
    const { text, isError } = readToolAnswer(answered);
    if (isError) throw new Error(READ_FAILED);
    return `## ${url}\n${url}\n\n${text}`;
  };
}

/// How researchers reach the web, or nothing without web search. Exa is asked directly, so each page it finds stays its own;
/// Decodo's tools are called as the agent would.
export function webReadingFor(
  config: Config,
  web: WebTools,
  signal: AbortSignal
): WebReading | undefined {
  const searchTool = web[SEARCH_TOOL];
  if (!searchTool) return undefined;
  if (config.exaApiKey) return createExaSearches(config.exaApiKey, { signal });

  const readTool = web[READ_TOOL];
  const read = readTool ? readWith(readTool) : undefined;
  return { search: searchWith(searchTool), read };
}
