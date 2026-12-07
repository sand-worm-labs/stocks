import type { AgentMessage } from "@/types/agent";

import { mapNotebooksByMessage } from "./links";

/// The latest notebook of the conversation that is research, not one such as the report's
export const findResearchNotebook = (
  messages: AgentMessage[],
  otherNotebooks: string[]
) =>
  [...mapNotebooksByMessage(messages).values()]
    .flat()
    .filter(({ documentId }) => !otherNotebooks.includes(documentId))
    .at(-1);
