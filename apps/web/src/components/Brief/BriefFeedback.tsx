"use client";

import type { CSSProperties } from "react";

import { findChangedPart } from "@/lib/brief/changed-part";
import type { BriefAnalysis } from "@/types/brief";

const CHIP =
  "border-border hover:border-primary hover:bg-hover-bg dark:border-border-tertiary dark:hover:bg-sidebar-hover rounded-full border px-3.5 py-1.5 text-left text-sm transition-[background-color,border-color] duration-200 ease-out";

type BriefFeedbackProps = {
  analysis: BriefAnalysis;
  // What is written now, so a suggestion can say what it would change
  text: string;
  examples: string[];
  onReplace: (text: string) => void;
};

const getStaggerStyle = (index: number) =>
  ({ "--index": index }) as CSSProperties;

export function BriefFeedback({
  analysis: { status, issues },
  text,
  examples,
  onReplace,
}: BriefFeedbackProps) {
  // A hint, never a wall: the idea can be sent as it is, and what it leaves out is asked in the chat
  if (status === "empty" || status === "unreadable") {
    const hint =
      status === "empty"
        ? "Say what you want to invest in, and how much if you know. Something like:"
        : "Send it as it is and I'll ask what's missing, or add how much, for how long and what you'd stomach losing. Something like:";
    return (
      <section className="flex flex-col gap-2" aria-live="polite">
        <p className="animate-fade-up text-ink-400 text-sm">{hint}</p>
        <div
          className="animate-fade-up flex flex-col items-start gap-1.5"
          style={getStaggerStyle(1)}
        >
          {examples.slice(0, 2).map(example => (
            <button
              key={example}
              type="button"
              title={example}
              onClick={() => onReplace(example)}
              className={`${CHIP} max-w-full truncate`}
            >
              {example}
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (status === "unrealistic") {
    return (
      <section
        className="animate-fade-up flex flex-col gap-1"
        aria-live="polite"
      >
        {issues.map(({ message, fixes }) => (
          <div key={message} className="flex flex-col gap-2">
            <p className="text-error text-[13px] leading-5">{message}</p>
            <div className="flex flex-wrap gap-2">
              {fixes.map(fix => {
                const change = findChangedPart(text, fix);
                const isSmall = change.length > 0 && change.length <= 40;
                return (
                  <button
                    key={fix}
                    type="button"
                    title={fix}
                    onClick={() => onReplace(fix)}
                    className="border-error/40 text-error hover:bg-error/10 hover:border-error max-w-full truncate rounded-full border px-3.5 py-1 text-xs font-medium transition-colors"
                  >
                    {isSmall ? `Use ${change}` : fix}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    );
  }

  // Anything still missing (goal, horizon, loss, budget) is asked after the idea is sent, in the strategy's chat, so the page takes only the prompt
  return null;
}
