"use client";

import type { ReactNode } from "react";

import { SavedSourcesContext } from "@/hooks/use-conversation-sources";
import type { Finding } from "@/types/design";

// Lets everything that lists sources, on the page and in the chat, count the ones the research result was saved with
export function SavedSources({
  sources,
  children,
}: {
  sources: Finding[];
  children: ReactNode;
}) {
  return <SavedSourcesContext value={sources}>{children}</SavedSourcesContext>;
}
