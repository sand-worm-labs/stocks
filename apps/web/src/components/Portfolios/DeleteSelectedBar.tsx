"use client";

import { useState } from "react";

import { buttonVariants } from "@/components/Button/Button";
import type { Portfolio } from "@/types/portfolios";

import { DeleteStrategiesDialog } from "./DeleteStrategiesDialog";
import type { Selection } from "./useSelection";

// What can be done with the ticked strategies. Nothing shows until one is ticked.
export function DeleteSelectedBar({ selection }: { selection: Selection }) {
  const { selected, selectable, select, clear } = selection;
  // What was ticked when Delete was pressed: the list changes under the dialog as prices arrive
  const [asked, setAsked] = useState<Portfolio[]>();

  return (
    <>
      {selected.length > 0 && (
        <div className="border-border-secondary dark:border-border-tertiary bg-block-surface flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm">
          <span className="font-medium">{selected.length} selected</span>
          {selected.length < selectable.length && (
            <button
              type="button"
              onClick={() => select(selectable, true)}
              className="text-ink-400 hover:text-ink-100"
            >
              Select all {selectable.length}
            </button>
          )}
          <button
            type="button"
            onClick={clear}
            className="text-ink-400 hover:text-ink-100"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => setAsked(selected)}
            className={buttonVariants({
              intent: "danger",
              size: "compact",
              className: "ml-auto",
            })}
          >
            Delete {selected.length}
          </button>
        </div>
      )}
      {asked && (
        <DeleteStrategiesDialog
          portfolios={asked}
          onClose={() => setAsked(undefined)}
          onDone={clear}
        />
      )}
    </>
  );
}
