"use client";

import { createContext, useContext } from "react";

import { useNotebookView } from "@/hooks/use-notebook-view";
import { isBeingResearched, stepsIn } from "@/lib/notebook/links";
import { researchNotebookIn } from "@/lib/notebook/research-link";
import { sourcesOf } from "@/lib/notebook/sources";
import type { AgentMessage } from "@/types/agent";
import type { Finding } from "@/types/design";

// What the strategy's research result was saved with. The page has it and the conversation doesn't, so it is handed down from there.
export const SavedSourcesContext = createContext<Finding[]>([]);

// Every page a conversation and its latest research notebook link to, and that notebook
export function useConversationSources(
  messages: AgentMessage[],
  isResearching = false,
  // Notebooks that are not the research, such as the report's
  otherNotebooks: string[] = []
) {
  const latest = researchNotebookIn(messages, otherNotebooks);
  const link = latest && { ...latest, revision: stepsIn(messages, latest) };
  const isLive = Boolean(link) && isBeingResearched(messages, link!);
  const { view } = useNotebookView(link, isResearching || isLive);
  const saved = useContext(SavedSourcesContext);
  const sources = sourcesOf(messages, view, saved);

  return { sources, link, isLive: isResearching || isLive };
}
