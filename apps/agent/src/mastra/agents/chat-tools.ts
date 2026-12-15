import type { Config } from "../../config";
import { pickChatTools, type connectTools } from "../mcp/stocks-mcp";
import type { TokenBudget } from "../token-budget";
import { gateDestructive, type Proposal } from "../tools/approvals";
import { createBrowserTools } from "../tools/browser-tool";
import { webReadingFor, type WebTools } from "../tools/research-web";
import {
  SUGGEST_TOOL,
  createSuggestionsTool,
} from "../tools/suggest-replies-tool";
import { reportFailures } from "../tools/tool-failures";
import { createResearchTeam } from "./research-team";
import type { Run } from "./stocks-agent";

type StocksTools = Awaited<ReturnType<typeof connectTools>>["tools"];

type ToolInputs = {
  config: Config;
  run: Run;
  signal: AbortSignal;
  stocks: StocksTools;
  web: WebTools;
  budget: TokenBudget;
};

// The Stocks tools as the chat has them: failures are logged, and a step that moves money is kept in `proposals` instead of run
function buildStocksTools({ run, stocks }: ToolInputs, proposals: Proposal[]) {
  const forChat = pickChatTools(stocks);
  const reported = reportFailures(forChat, run.requestId);
  return gateDestructive(reported, run.strategyId, proposals);
}

// The researchers, checker and writer the agent hands research to, none without web search
function buildResearchTeam({ config, run, signal, web, budget }: ToolInputs) {
  const reading = webReadingFor(config, web, signal);
  return createResearchTeam({ config, run, signal }, reading, budget);
}

/// Everything the agent can use for one message, and the sub-agents it can hand research to, with what it will have asked to be
/// confirmed and offered by the end of it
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
    [SUGGEST_TOOL]: createSuggestionsTool(suggestions),
  };
  const team = buildResearchTeam(inputs);
  return { tools, team, canSearch, canBrowse, proposals, suggestions };
}
