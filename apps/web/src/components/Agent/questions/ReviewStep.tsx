import { PiPencilSimple } from "react-icons/pi";

import { describeDraft, type Drafts } from "@/lib/agent/questions";
import type { Question } from "@/types/agent";

import { ROW } from "./styles";

type ReviewStepProps = {
  questions: Question[];
  drafts: Drafts;
  onChange: (index: number) => void;
};

// Everything picked, before any of it is saved. A row goes back to its question.
export function ReviewStep({ questions, drafts, onChange }: ReviewStepProps) {
  return (
    <ul className="flex flex-col gap-1">
      {questions.map((question, index) => {
        const picked = describeDraft(question, drafts[question.id]);
        return (
          <li key={question.id}>
            <button
              type="button"
              onClick={() => onChange(index)}
              className={`${ROW} w-full text-left`}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-ink-400 text-xs">{question.prompt}</span>
                <span className="text-[13px] font-medium [overflow-wrap:anywhere]">
                  {picked ?? "Skipped, not set"}
                </span>
              </span>
              <PiPencilSimple
                size={14}
                aria-hidden="true"
                className="text-ink-400 flex-none"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
