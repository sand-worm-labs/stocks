"use client";

import { PiPlay } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { RESEARCH_ACTIONS } from "@/constants/research";
import { askAgent } from "@/lib/agent/ask";

const [, BACKTEST] = RESEARCH_ACTIONS;

// A backtest is never run unasked: this says there is none, and is the way to ask for one
export function NoBacktest({ canAsk }: { canAsk: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-ink-400 text-sm">
        No backtest yet. It runs only when you ask for one.
      </p>
      {canAsk && (
        <button
          type="button"
          onClick={() => askAgent(BACKTEST.message)}
          className={buttonVariants({ intent: "outline", size: "compact" })}
        >
          <PiPlay size={14} aria-hidden="true" />
          {BACKTEST.label}
        </button>
      )}
    </div>
  );
}
