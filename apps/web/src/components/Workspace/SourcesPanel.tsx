"use client";

import { ResearchSources } from "@/components/Research/ResearchSources";
import { useResearchThread } from "@/hooks/use-research-thread";

type SourcesPanelProps = {
  // Only a strategy the person made has research kept for it
  strategyId?: string;
  idea?: string;
  stocks?: string[];
  isResearching?: boolean;
};

// Everything the strategy rests on. Anything more is looked up by asking in the chat.
export function SourcesPanel({
  strategyId,
  idea,
  stocks = [],
  isResearching,
}: SourcesPanelProps) {
  const { sources } = useResearchThread(strategyId, isResearching);

  return <ResearchSources idea={idea} stocks={stocks} findings={sources} />;
}
