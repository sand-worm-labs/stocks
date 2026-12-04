import type { Config } from "../../config";
import { SEARCH_TIME_SHARE } from "../../constants";
import type { connectWebSearch } from "../mcp/decodo-mcp";
import { chatTools, type connectTools } from "../mcp/stocks-mcp";
import { gateDestructive, type Proposal } from "../tools/approvals";
import { browserTools } from "../tools/browser-tool";
import { recordingReads, researchCheckTool } from "../tools/research-check";
import { SUGGEST_TOOL, suggestionsTool } from "../tools/suggest-replies-tool";
import { reportFailures } from "../tools/tool-failures";
import { researchJudge } from "./research-judge";
import type { Run } from "./stocks-agent";

type StocksTools = Awaited<ReturnType<typeof connectTools>>["tools"];
type WebTools = Awaited<ReturnType<typeof connectWebSearch>>["tools"];

type ToolInputs = {
  config: Config;
  run: Run;
  signal: AbortSignal;
  stocks: StocksTools;
  web: WebTools;
};

// The Stocks tools as the chat has them: failures are logged, and a step that moves money is kept in `proposals` instead of run
function stocksTools({ run, stocks }: ToolInputs, proposals: Proposal[]) {
  const forChat = chatTools(stocks);
  const reported = reportFailures(forChat, run.requestId);
  return gateDestructive(reported, run.strategyId, proposals);
}

// The check of what was searched and read, which there is only with web search
function checkingTools(inputs: ToolInputs, reads: string[]) {
  const { config, run, signal } = inputs;
  const searchMs = config.maxSeconds * 1000 * SEARCH_TIME_SHARE;
  const check = researchCheckTool({
    reads,
    judge: researchJudge(config, run, signal),
    searchUntil: Date.now() + searchMs,
    requestId: run.requestId,
  });
  return { check_research: check };
}

/// Everything the agent can use for one message, with what it will have asked to be confirmed and offered by the end of it
export function toolsFor(inputs: ToolInputs) {
  const proposals: Proposal[] = [];
  const suggestions: string[] = [];
  const stocks = stocksTools(inputs, proposals);
  const canSearch = Object.keys(inputs.web).length > 0;
  const browser = browserTools(inputs.config.browser);
  const canBrowse = Object.keys(browser).length > 0;
  // What the web tools answered, for the research check to judge
  const reads: string[] = [];
  const readers = recordingReads({ ...inputs.web, ...browser }, reads);
  const checking = canSearch ? checkingTools(inputs, reads) : {};
  const tools = {
    ...stocks,
    ...readers,
    ...checking,
    [SUGGEST_TOOL]: suggestionsTool(suggestions),
  };
  return { tools, canSearch, canBrowse, proposals, suggestions };
}
