import type { Config } from "../../config";
import { SEARCH_TIME_SHARE } from "../../constants";
import { pickChatTools, type connectTools } from "../mcp/stocks-mcp";
import { gateDestructive, type Proposal } from "../tools/approvals";
import { createBrowserTools } from "../tools/browser-tool";
import {
  RESEARCH_TOOL,
  researchTool,
  searchWith,
} from "../tools/research-tool";
import {
  SUGGEST_TOOL,
  createSuggestionsTool,
} from "../tools/suggest-replies-tool";
import { reportFailures } from "../tools/tool-failures";
import { createExaSearches, SEARCH_TOOL } from "../tools/web-search";
import { createResearchJudge } from "./research-judge";
import { createResearchPlanner } from "./research-planner";
import type { Run } from "./stocks-agent";

type StocksTools = Awaited<ReturnType<typeof connectTools>>["tools"];
// Web search's tools by name, none when there is no search
type WebTools = Record<string, object>;

type ToolInputs = {
  config: Config;
  run: Run;
  signal: AbortSignal;
  stocks: StocksTools;
  web: WebTools;
};

// The Stocks tools as the chat has them: failures are logged, and a step that moves money is kept in `proposals` instead of run
function buildStocksTools({ run, stocks }: ToolInputs, proposals: Proposal[]) {
  const forChat = pickChatTools(stocks);
  const reported = reportFailures(forChat, run.requestId);
  return gateDestructive(reported, run.strategyId, proposals);
}

// Research as fixed steps, which there is only with web search
function buildResearchTools(
  inputs: ToolInputs
): Record<string, ReturnType<typeof researchTool>> {
  const { config, run, signal, web } = inputs;
  const searchTool = web[SEARCH_TOOL];
  if (!searchTool) return {};

  const asking = { config, run, signal };
  const { exaApiKey } = config;
  // Exa is asked directly, so each page it finds stays its own
  const searches = exaApiKey
    ? createExaSearches(exaApiKey, { signal })
    : { search: searchWith(searchTool) };
  const searchMs = config.maxSeconds * 1000 * SEARCH_TIME_SHARE;
  const research = researchTool({
    ...searches,
    plan: createResearchPlanner(asking),
    judge: createResearchJudge(asking),
    searchUntil: Date.now() + searchMs,
    signal,
    requestId: run.requestId,
  });
  return { [RESEARCH_TOOL]: research };
}

/// Everything the agent can use for one message, with what it will have asked to be confirmed and offered by the end of it
export function buildTools(inputs: ToolInputs) {
  const proposals: Proposal[] = [];
  const suggestions: string[] = [];
  const stocks = buildStocksTools(inputs, proposals);
  const canSearch = Object.keys(inputs.web).length > 0;
  const browser = createBrowserTools(inputs.config.browser);
  const canBrowse = Object.keys(browser).length > 0;
  const webTools = { ...inputs.web, ...browser };
  const readers = reportFailures(webTools, inputs.run.requestId);
  const tools = {
    ...stocks,
    ...readers,
    ...buildResearchTools(inputs),
    [SUGGEST_TOOL]: createSuggestionsTool(suggestions),
  };
  return { tools, canSearch, canBrowse, proposals, suggestions };
}
