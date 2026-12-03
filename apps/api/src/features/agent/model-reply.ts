import { issueAppAgentToken } from "@/features/auth/mcp-oauth/oauth";
import {
  askAgentApp,
  type ProposedCall,
  type Turn,
} from "@/infrastructure/agent-app/agent-app";

import { HISTORY_TURN_CHARS, HISTORY_TURNS } from "./agent.constants";
import { NOTHING_MOVES, TEXT } from "./conversation/conversation.constants";
import { reply, say } from "./conversation/replies";
import type { AgentMessageRow } from "./entities/agent-message.entity";
import type { Reply } from "./types/agent-message.types";

const textOf = (blocks: AgentMessageRow["blocks"]) =>
  blocks
    .map(block => (block.type === "text" ? block.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();

/// What was said before, as the model reads a conversation: what the person and the agent said in words, oldest first. The
/// steps and cards between are left out, since the model gets its own tools to look at the strategy again, and the figures
/// in them go stale.
export function earlierTurns(
  rows: Pick<AgentMessageRow, "author" | "blocks">[]
): Turn[] {
  const turns = rows.flatMap((row): Turn[] => {
    const content = textOf(row.blocks).slice(0, HISTORY_TURN_CHARS);
    if (!content) return [];
    return [{ role: row.author === "user" ? "user" : "assistant", content }];
  });
  return turns.slice(-HISTORY_TURNS);
}

// What the model needs to answer one message in the chat of one strategy
export type ModelAsk = {
  ownerId: string;
  sandwormToken: string;
  strategyId: string;
  text: string;
  model: string;
  earlier: Turn[];
};

// What the model came back with: what it said, and the one step it asked for that moves money, as a card to confirm
export type ModelReply = { said?: Reply; proposal?: Reply; dropped: number };

// The card the person confirms. It is spelled out from the call (by the agent app), not from what the model said about it.
function cardFor(call: ProposedCall): Reply {
  const { tool, args, title, rows } = call;
  return {
    blocks: [say(`${TEXT.proposals.toolIntro} ${NOTHING_MOVES}`)],
    proposal: {
      step: { kind: "tool", tool, args },
      title,
      rows,
      confirmLabel: title,
    },
  };
}

/// What the model says to one message, as messages of the chat. It acts as the person, with a token made for this message
/// alone. Only one card is ever live, so the first step it asked for is shown and the rest are counted. Anything it can't
/// answer is an AgentAppError, which the chat covers by answering from its rules.
export async function modelReply(
  agentUrl: string,
  ask: ModelAsk
): Promise<ModelReply> {
  const token = await issueAppAgentToken(ask.ownerId);
  const { text, proposals } = await askAgentApp(agentUrl, {
    token,
    sandwormToken: ask.sandwormToken,
    strategyId: ask.strategyId,
    model: ask.model,
    message: ask.text,
    earlier: ask.earlier,
  });

  const [first] = proposals;
  return {
    said: text ? reply(say(text)) : undefined,
    proposal: first ? cardFor(first) : undefined,
    dropped: Math.max(proposals.length - 1, 0),
  };
}
