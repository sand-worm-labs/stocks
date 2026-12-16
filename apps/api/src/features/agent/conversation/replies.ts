import type { Tone } from "@/features/research/types/tone.types";
import type {
  AgentAction,
  AgentBlock,
  ErrorFix,
  Reply,
} from "@/features/agent/types/agent-message.types";

// The small pieces every answer is put together from

export const say = (text: string): AgentBlock => ({ type: "text", text });

// Something that went wrong, which is not drawn as an answer
export const toErrorBlock = (text: string, fix?: ErrorFix): AgentBlock => ({
  type: "error",
  text,
  ...(fix && { fix }),
});

export const offer = (...chips: string[]): AgentBlock => ({
  type: "chips",
  chips,
});

export const note = (label: string, text: string, tone?: Tone): AgentBlock => ({
  type: "note",
  label,
  text,
  tone,
});

// What a reply says in words, for a caller that reads it rather than shows it
export const textOfReply = ({ blocks }: Reply) =>
  blocks
    .flatMap(block =>
      block.type === "text" || block.type === "note" ? [block.text] : []
    )
    .join(" ");

export const link = (
  label: string,
  route: AgentAction["route"],
  slug: string,
  intent: AgentAction["intent"] = "outline"
): AgentAction => ({
  label,
  route,
  slug,
  intent,
});

export const toLinks = (...actions: AgentAction[]): AgentBlock => ({
  type: "actions",
  actions,
});

export const reply = (...blocks: AgentBlock[]): Reply => ({ blocks });
