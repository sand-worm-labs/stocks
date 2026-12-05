"use client";

import type { ReactNode } from "react";

import { ResearchFindings } from "@/components/Research/ResearchFindings";
import { useIsSavingResearch } from "@/hooks/use-is-saving-research";
import { useResearchThread } from "@/hooks/use-research-thread";

import { NotebookPanel } from "./NotebookPanel";
import { NotebookSkeleton } from "./NotebookSkeleton";

type StrategyNotebookProps = {
  strategyId: string;
  isResearching?: boolean;
  // Whether more of it is being written right now, so there is room held for what is coming
  isWriting?: boolean;
  // Said when there is no research yet, where the place for it would otherwise be blank
  empty?: ReactNode;
};

// The strategy's research, in the page itself: what was found before its rules were written, and the cells of its latest research notebook.
// Both come from the strategy's conversation, where whoever did the research (Sandworm's agent, the app's, or one from outside) left it.
export function StrategyNotebook({
  strategyId,
  isResearching = false,
  isWriting = false,
  empty = null,
}: StrategyNotebookProps) {
  const { findings, link } = useResearchThread(strategyId, isResearching);
  const isSaving = useIsSavingResearch(strategyId);
  const isExpecting = isWriting || isSaving;
  if (!link && !findings.length && !isExpecting) return empty;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Once there is a notebook the findings are a cell of it */}
      {!link && <ResearchFindings findings={findings} />}
      {link && (
        <section aria-label="Research notebook">
          <NotebookPanel link={link} isExpecting={isExpecting} />
        </section>
      )}
      {/* With a notebook, it holds the room itself */}
      {!link && isExpecting && <NotebookSkeleton />}
    </div>
  );
}
