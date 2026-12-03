import type { EntityManager } from "typeorm";

import type { AgentMessageRow } from "../entities/agent-message.entity";
import type {
  AgentBlock,
  AgentMessage,
  ProposalStatus,
  Reply,
} from "../types/agent-message.types";

// The ids of the rows an UPDATE ... RETURNING "id" changed. For an UPDATE the driver answers with the rows and then the
// count, so the rows are the first of the two; reading the answer as the rows themselves would count a change that
// never happened.
export async function idsChangedBy(
  manager: EntityManager,
  sql: string,
  params: unknown[]
) {
  const [rows]: [{ id: string }[], number] = await manager.query(sql, params);
  return rows.map(({ id }) => id);
}

// The cards a message keeps apart from its blocks, as blocks after them
function cardsOf({ id, proposal, questions }: AgentMessageRow): AgentBlock[] {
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
    });
  return cards;
}

export function toMessage(row: AgentMessageRow): AgentMessage {
  return {
    id: row.id,
    from: row.author,
    blocks: [...row.blocks, ...cardsOf(row)],
    at: row.createdAt.toISOString(),
  };
}

/// The row for something the agent said. A step it asks the person to confirm starts out pending.
// Messages are read back in the order of their times
export function timeAfter(messages: AgentMessage[]) {
  return new Date(
    Math.max(Date.now(), ...messages.map(({ at }) => Date.parse(at) + 1))
  );
}

export function rowOf(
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
  return idsChangedBy(
    manager,
    `UPDATE "agent_messages" SET "questions" = jsonb_set("questions", '{status}', '"superseded"')
     WHERE "strategy_id" = $1 AND "questions"->>'status' = 'open' RETURNING "id"`,
    [strategyId]
  );
}

/// Older steps still waiting for a confirm are off the table once a new one is proposed, so only one button is ever live. Says which
/// were taken off.
export function supersedePending(manager: EntityManager, strategyId: string) {
  return idsChangedBy(
    manager,
    `UPDATE "agent_messages" SET "proposal" = jsonb_set("proposal", '{status}', '"cancelled"')
     WHERE "strategy_id" = $1 AND "proposal"->>'status' = 'pending' RETURNING "id"`,
    [strategyId]
  );
}
