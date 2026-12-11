import {
  type EntityManager,
  type FindOptionsWhere,
  JsonContains,
} from "typeorm";

import { AgentMessageRow } from "../entities/agent-message.entity";
import type {
  AgentBlock,
  AgentMessage,
  ProposalStatus,
  Reply,
} from "../types/agent-message.types";
import type { QuestionSetStatus } from "../types/question.types";

/// Moves the card (a proposed step, or a set of questions) of every message found from one status to another, if it is in the one expected.
/// Says which messages were moved. They are locked while they are, so of two callers only the first finds them.
export function moveCards(
  manager: EntityManager,
  card: "proposal" | "questions",
  where: FindOptionsWhere<AgentMessageRow>,
  from: ProposalStatus | QuestionSetStatus,
  to: ProposalStatus | QuestionSetStatus
) {
  return manager.transaction(async tx => {
    const found = await tx.find(AgentMessageRow, {
      where: { ...where, [card]: JsonContains({ status: from }) },
      lock: { mode: "pessimistic_write" },
    });
    for (const row of found) Object.assign(row[card]!, { status: to });
    await tx.save(found);
    return found.map(({ id }) => id);
  });
}

// The cards a message keeps apart from its blocks, as blocks after them
function listCards({ id, proposal, questions }: AgentMessageRow): AgentBlock[] {
  const cards: AgentBlock[] = [];
  if (questions) cards.push({ type: "questions", id, ...questions });
  if (proposal)
    cards.push({
      type: "proposal",
      id,
      title: proposal.title,
      rows: proposal.rows,
      status: proposal.status,
      confirmLabel: proposal.confirmLabel,
      ...(proposal.step.kind === "wallet-trade" && {
        trade: proposal.step.trade,
      }),
    });
  return cards;
}

export function toMessage(row: AgentMessageRow): AgentMessage {
  return {
    id: row.id,
    from: row.author,
    blocks: [...row.blocks, ...listCards(row)],
    at: row.createdAt.toISOString(),
    ...(row.author === "user" && !row.milestone && { isEditable: true }),
  };
}

/// The row for something the agent said. A step it asks the person to confirm starts out pending.
// Messages are read back in the order of their times
export function getTimeAfter(messages: AgentMessage[]) {
  return new Date(
    Math.max(Date.now(), ...messages.map(({ at }) => Date.parse(at) + 1))
  );
}

export function toRow(
  ownerId: string,
  strategyId: string,
  said: Reply,
  createdAt: Date
) {
  const proposal = said.proposal && {
    ...said.proposal,
    status: "pending" as ProposalStatus,
  };
  return {
    strategyId,
    ownerId,
    author: "agent" as const,
    blocks: said.blocks,
    proposal: proposal ?? null,
    createdAt,
  };
}

/// An older card of questions is off the table once a new one is asked, so only one is ever open
export function supersedeQuestions(manager: EntityManager, strategyId: string) {
  return moveCards(manager, "questions", { strategyId }, "open", "superseded");
}

/// Older steps still waiting for a confirm are off the table once a new one is proposed, so only one button is ever live. Says which
/// were taken off.
export function supersedePending(manager: EntityManager, strategyId: string) {
  return moveCards(manager, "proposal", { strategyId }, "pending", "cancelled");
}
