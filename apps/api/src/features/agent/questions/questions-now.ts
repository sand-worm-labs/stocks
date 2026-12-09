import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import type { AgentBlock, AgentMessage } from "../types/agent-message.types";
import { findStillAsked } from "./check-answers";

type QuestionsBlock = Extract<AgentBlock, { type: "questions" }>;

function refreshBlock(
  block: QuestionsBlock,
  record: StrategyRecord
): QuestionsBlock {
  if (block.status !== "open") return block;
  if (record.status !== "draft" || record.stage !== "rules")
    return { ...block, status: "locked" };
  const items = findStillAsked(block.items, record);
  if (!items.length) return { ...block, status: "answered" };
  return { ...block, items };
}

type ProposalBlock = Extract<AgentBlock, { type: "proposal" }>;

// A trade for the wallet is priced when it is signed, so it can't go stale by waiting. It can by the strategy having been traded another way
// since (the page's own buttons), or closed, when pressing it would trade a second time what was asked for once.
function refreshProposal(
  block: ProposalBlock,
  record: StrategyRecord,
  at: string
): ProposalBlock {
  if (block.status !== "pending" || !block.trade) return block;
  const lastTradeAt = record.ledger?.at(-1)?.at;
  const isTradedSince = lastTradeAt !== undefined && lastTradeAt > at;
  return isTradedSince || record.status === "closed"
    ? { ...block, status: "cancelled" }
    : block;
}

/// A message's card as the strategy stands now: a rule set in the diagram or by another agent drops its question, and confirmed rules
/// close the card
export function asNow(
  message: AgentMessage,
  record: StrategyRecord
): AgentMessage {
  const blocks = message.blocks.map(block => {
    if (block.type === "questions") return refreshBlock(block, record);
    if (block.type === "proposal")
      return refreshProposal(block, record, message.at);
    return block;
  });
  return { ...message, blocks };
}
