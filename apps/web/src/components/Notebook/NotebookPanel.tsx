"use client";

import { useState } from "react";
import { PiArrowUpRight } from "react-icons/pi";

import { reportFont } from "@/config/fonts";
import { useNotebookView } from "@/hooks/use-notebook-view";
import type { NotebookLink } from "@/lib/notebook/links";
import type { NotebookTile } from "@/lib/notebook/view";
import { cn } from "@/lib/utils";

import { NotebookCell } from "./NotebookCell";
import { NotebookSkeleton } from "./NotebookSkeleton";

const TABS = [
  { id: "notebook", label: "Notebook" },
  { id: "dashboard", label: "Highlights" },
] as const;

type Tab = (typeof TABS)[number]["id"];

function Tile({ tile }: { tile: NotebookTile }) {
  if (tile.kind === "heading")
    return (
      <h3 className={cn(reportFont.className, "text-lg font-semibold")}>
        {tile.text}
      </h3>
    );

  return <NotebookCell cell={tile} />;
}

type NotebookPanelProps = {
  link: NotebookLink;
  // More is being written or saved into it, so there is room held for what is coming
  isExpecting?: boolean;
};

// The research notebook, read-only, filling in as the agent works. What is in it is the agent's choice: Notebook is every cell
// it hasn't hidden, Highlights is what it put on the dashboard.
export function NotebookPanel({
  link,
  isExpecting = false,
}: NotebookPanelProps) {
  const { view, hasFailed, isUpdating } = useNotebookView(link);
  const [picked, setPicked] = useState<Tab>("notebook");
  const hasHighlights = Boolean(view?.dashboard.length);
  const tab = hasHighlights ? picked : "notebook";
  const tiles = view?.[tab] ?? [];

  const isFirstRead = !view && !hasFailed;
  if (isFirstRead) return <NotebookSkeleton />;
  const isPulling = isExpecting || isUpdating;

  return (
    <div data-block className="flex w-full flex-col gap-4">
      {/* The page already says the strategy's name, so the notebook's own title is left to the notebook */}
      <header className="flex items-center justify-between gap-2 text-xs">
        <div className="flex gap-1">
          {hasHighlights &&
            TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setPicked(id)}
                className={cn(
                  "rounded-full px-2.5 py-1 font-medium",
                  tab === id ? "bg-hover-bg" : "text-ink-400"
                )}
              >
                {label}
              </button>
            ))}
        </div>
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink-400 hover:text-ink-100 flex items-center gap-1 whitespace-nowrap"
        >
          Open notebook
          <PiArrowUpRight aria-hidden="true" />
        </a>
      </header>
      {hasFailed && !view && (
        <p className="text-ink-400 text-xs">
          The notebook can&rsquo;t be shown here just now.
        </p>
      )}
      {/* A cell slides open as it arrives, so what is under it moves down smoothly while the agent writes */}
      {tiles.map(tile => (
        <div key={tile.id} className="animate-row-in grid">
          <div className="min-h-0 overflow-hidden">
            <Tile tile={tile} />
          </div>
        </div>
      ))}
      {isPulling && <NotebookSkeleton />}
    </div>
  );
}
