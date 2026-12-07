"use client";

import { type FormEvent, useState } from "react";
import { PiArrowRight, PiGlobe } from "react-icons/pi";

import { buildSearchAsk } from "@/components/Research/research-asks";
import { ResearchSources } from "@/components/Research/ResearchSources";
import { useResearchThread } from "@/hooks/use-research-thread";
import { askAgent } from "@/lib/agent/ask";

import { SourcesRail } from "./SourcesRail";

type SourcesPanelProps = {
  // Only a strategy the person made has research kept for it and an agent that takes a search
  strategyId?: string;
  idea?: string;
  stocks?: string[];
  isResearching?: boolean;
};

// The left of the workspace: a way to look something up, and everything the strategy rests on
export function SourcesPanel({
  strategyId,
  idea,
  stocks = [],
  isResearching,
}: SourcesPanelProps) {
  const { sources } = useResearchThread(strategyId, isResearching);
  const [search, setSearch] = useState("");
  const canSearch = search.trim().length > 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSearch) return;
    askAgent(buildSearchAsk(search.trim()));
    setSearch("");
  };

  return (
    <div className="flex flex-col gap-4">
      {strategyId && (
        <form
          onSubmit={submit}
          className="bg-hover-bg flex flex-col gap-3 rounded-3xl p-3 dark:bg-white/5"
        >
          <input
            aria-label="Search the web for new sources"
            placeholder="Search the web for new sources"
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="w-full min-w-0 bg-transparent px-1.5 pt-1 text-sm outline-none max-lg:text-base"
          />
          <div className="flex items-center justify-between gap-2">
            {/* Where it looks. The web is the only place, so there is nothing to choose */}
            <span className="bg-block-surface flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px]">
              <PiGlobe aria-hidden="true" size={16} />
              Web
            </span>
            <button
              type="submit"
              aria-label="Search"
              disabled={!canSearch}
              className="enabled:bg-block-surface flex size-9 flex-none items-center justify-center rounded-full disabled:opacity-40"
            >
              <PiArrowRight aria-hidden="true" size={18} />
            </button>
          </div>
        </form>
      )}
      <ResearchSources idea={idea} stocks={stocks} findings={sources} />
      <SourcesRail stocks={stocks} findings={sources} />
    </div>
  );
}
