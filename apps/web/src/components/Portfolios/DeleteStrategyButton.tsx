"use client";

import { useState } from "react";
import { PiTrash } from "react-icons/pi";

import type { Portfolio } from "@/types/portfolios";

import { DeleteStrategiesDialog } from "./DeleteStrategiesDialog";

// The trash can on a strategy's row
export function DeleteStrategyButton({ portfolio }: { portfolio: Portfolio }) {
  const [asked, setAsked] = useState<Portfolio>();

  // Made-up strategies are not stored, so there is nothing to delete
  if (!portfolio.own) return null;

  return (
    // Clicks in the dialog reach React parents too, and a table row would take them as a click to open the strategy
    <span className="inline-flex" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => setAsked(portfolio)}
        aria-label={`Delete ${portfolio.name}`}
        title="Delete"
        className="text-ink-400 hover:bg-hover-bg flex size-10 items-center justify-center rounded-xl transition-colors hover:text-red-500"
      >
        <PiTrash size={18} aria-hidden="true" />
      </button>
      {asked && (
        <DeleteStrategiesDialog
          portfolios={[asked]}
          onClose={() => setAsked(undefined)}
        />
      )}
    </span>
  );
}
