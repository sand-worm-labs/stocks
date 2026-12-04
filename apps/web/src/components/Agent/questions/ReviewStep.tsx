import type { CSSProperties } from "react";
import { PiPencilSimple } from "react-icons/pi";

import { describeDraft, type Drafts } from "@/lib/agent/questions";
import { cn } from "@/lib/utils";
import type { Question } from "@/types/agent";

import { TILE } from "./styles";

type ReviewStepProps = {
  questions: Question[];
  drafts: Drafts;
  onChange: (index: number) => void;
};

// Everything picked, before any of it is saved. A row goes back to its question.
export function ReviewStep({ questions, drafts, onChange }: ReviewStepProps) {
  return (
    <ul className="flex flex-col gap-2">
      {questions.map((question, index) => {
        const picked = describeDraft(question, drafts[question.id]);
        return (
          <li
            key={question.id}
            className="animate-fade-up"
            style={{ "--index": index } as CSSProperties} // React's types leave out custom properties
          >
            <button
              type="button"
              onClick={() => onChange(index)}
              className={cn(TILE, "group w-full text-left")}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-ink-400 text-xs">{question.prompt}</span>
                <span
                  className={cn(
                    "text-base font-medium [overflow-wrap:anywhere]",
                    !picked && "text-ink-400 text-sm font-normal"
                  )}
                >
                  {picked ?? "Skipped, not set"}
                </span>
              </span>
              <PiPencilSimple
                size={15}
                aria-hidden="true"
                className="text-ink-400 group-hover:text-ink-100 flex-none transition-colors"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
