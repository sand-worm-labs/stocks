import type { AgentMessage } from "@/types/agent";

import { notebooksByMessage } from "./links";

/// The latest notebook of the conversation that is research, not one such as the report's
export const researchNotebookIn = (
  messages: AgentMessage[],
  otherNotebooks: string[]
) =>
  [...notebooksByMessage(messages).values()]
    .flat()
    .filter(({ documentId }) => !otherNotebooks.includes(documentId))
    .at(-1);
