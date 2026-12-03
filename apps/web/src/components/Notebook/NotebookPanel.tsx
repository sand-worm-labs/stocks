"use client";

import { useState } from "react";

import { useNotebookView } from "@/hooks/use-notebook-view";
import type { NotebookLink } from "@/lib/notebook/links";
import type { NotebookTile } from "@/lib/notebook/view";
import { cn } from "@/lib/utils";

import { NotebookOutputView } from "./NotebookOutputView";

const TABS = [
  { id: "dashboard", label: "Highlights" },
  { id: "notebook", label: "Notebook" },
] as const;

type Tab = (typeof TABS)[number]["id"];

function Tile({ tile }: { tile: NotebookTile }) {
  if (tile.kind === "heading")
    return <h3 className="pt-1 text-[13px] font-semibold">{tile.text}</h3>;

  return (
    <section className="border-border-secondary dark:border-border-tertiary flex min-w-0 flex-col gap-2 rounded-xl border p-3 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
      {tile.title && <h4 className="text-xs font-semibold">{tile.title}</h4>}
      {tile.outputs.map((output, index) => (
        <NotebookOutputView key={index} output={output} label={tile.title} />
      ))}
    </section>
  );
}

type NotebookPanelProps = { link: NotebookLink; isLive: boolean };

// The research notebook, in the chat, filling in as the agent works. What is in it is the agent's choice: Highlights is what it put on the
// dashboard, Notebook is every cell it hasn't hidden.
export function NotebookPanel({ link, isLive }: NotebookPanelProps) {
  const { view, hasFailed } = useNotebookView(link, isLive);
  const [picked, setPicked] = useState<Tab>("dashboard");
  const hasHighlights = Boolean(view?.dashboard.length);
  const tab = hasHighlights ? picked : "notebook";
  const tiles = view?.[tab] ?? [];

  if (!view && !hasFailed) return null;

  return (
    <div data-block className="flex w-full flex-col gap-2">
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
          className="text-ink-400 hover:text-ink-100 whitespace-nowrap"
        >
          Open notebook ↗
        </a>
      </header>
      {hasFailed && !view && (
        <p className="text-ink-400 text-xs">
          The notebook can&rsquo;t be shown here just now.
        </p>
      )}
      {tiles.map(tile => (
        <Tile key={tile.id} tile={tile} />
      ))}
    </div>
  );
}
