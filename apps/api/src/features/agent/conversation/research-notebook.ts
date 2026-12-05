import type { ResearchRun } from "@/features/strategies/types/strategy-record";

import type { AgentBlock } from "../types/agent-message.types";

// The same notebook is linked as its editor, its page or one of its blocks, so it is known by its document
const findDocumentId = (url: string) =>
  /\/documents\/([0-9a-f-]{36})/i.exec(url)?.[1] ?? url;

// A backtest has a notebook of its own: the one its report links to, the one a run is filling, and those of runs told in the chat
function listBacktestDocuments(blocks: AgentBlock[], backtest?: ResearchRun) {
  const told = blocks.flatMap(block =>
    block.type === "sandworm-run" ? [block.notebookUrl] : []
  );
  const filling = backtest?.progress?.map(step => step.url) ?? [];
  const urls = [...told, ...filling, backtest?.result?.notebook.url];
  const known = urls.filter(url => url !== undefined);
  return new Set(known.map(findDocumentId));
}

/// The latest research notebook the conversation has, so what is researched next is added to it and not to a new one.
/// Never a backtest's: `backtest` is the strategy's run, whose notebook the chat may not have been told of. Nor any of `others`, which are
/// known to be for something else.
export function findResearchNotebook(
  blocks: AgentBlock[],
  backtest?: ResearchRun,
  others: string[] = []
) {
  const backtests = listBacktestDocuments(blocks, backtest);
  const taken = new Set([...backtests, ...others.map(findDocumentId)]);
  const urls = blocks.flatMap(block => {
    if (block.type !== "tool-run" || !block.notebookUrl) return [];
    if (taken.has(findDocumentId(block.notebookUrl))) return [];
    return [block.notebookUrl];
  });
  return urls.at(-1);
}
