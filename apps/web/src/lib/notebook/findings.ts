import type { AgentMessage } from "@/types/agent";
import type { Finding } from "@/types/design";

/// What the research before the rules found, as the strategy's conversation keeps it
export const listFindings = (messages: AgentMessage[]): Finding[] =>
  messages
    .flatMap(({ blocks }) =>
      blocks.flatMap(block => (block.type === "tool-run" ? block.steps : []))
    )
    .flatMap(({ tool, text, url }) =>
      tool === "finding" && url ? [{ text, url }] : []
    );
