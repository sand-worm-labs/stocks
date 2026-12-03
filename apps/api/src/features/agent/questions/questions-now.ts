import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import type { AgentBlock, AgentMessage } from "../types/agent-message.types";
import { stillAsked } from "./check-answers";

type QuestionsBlock = Extract<AgentBlock, { type: "questions" }>;

function blockNow(
  block: QuestionsBlock,
  record: StrategyRecord
): QuestionsBlock {
  if (block.status !== "open") return block;
  if (record.status !== "draft" || record.stage !== "rules")
    return { ...block, status: "locked" };
  const items = stillAsked(block.items, record);
  if (!items.length) return { ...block, status: "answered" };
  return { ...block, items };
}

/// A message's card as the strategy stands now: a rule set in the diagram or by another agent drops its question, and confirmed rules
/// close the card
export function asNow(
  message: AgentMessage,
  record: StrategyRecord
): AgentMessage {
  const blocks = message.blocks.map(block =>
    block.type === "questions" ? blockNow(block, record) : block
  );
  return { ...message, blocks };
}
