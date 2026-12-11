import type { CSSProperties } from "react";
import { PiPencilSimple } from "react-icons/pi";

import { OTHER_MAX_LENGTH } from "@/lib/agent/questions";
import { cn } from "@/lib/utils";
import type { QuestionOption } from "@/types/agent";

import { RecommendedTag } from "./RecommendedTag";
import { SelectedMark } from "./SelectedMark";
import { KEYCAP, TEXT_INPUT, TILE } from "./styles";

type ChoiceInputProps = {
  name: string;
  options: QuestionOption[];
  allowsOther: boolean;
  // What is picked or written; missing when nothing is
  draft?: string;
  recommended?: string;
  onDraft: (draft: string) => void;
};

// One of a few answers, or the person's own. Native radios, so the arrow keys move between them.
export function ChoiceInput({
  name,
  options,
  allowsOther,
  draft,
  recommended,
  onDraft,
}: ChoiceInputProps) {
  const isOffered = options.some(({ value }) => value === draft);
  const isOther = draft !== undefined && !isOffered;

  return (
    <div role="radiogroup" className="flex flex-col gap-0.5">
      {options.map(({ value, label, hint }, index) => (
        <label
          key={value}
          className={cn(TILE, "group animate-fade-up")}
          style={{ "--index": index } as CSSProperties} // React's types leave out custom properties
        >
          <input
            type="radio"
            name={name}
            checked={draft === value}
            onChange={() => onDraft(value)}
            className="sr-only"
          />
          <span aria-hidden="true" className={KEYCAP}>
            {index + 1}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-medium">{label}</span>
            {hint && <span className="text-ink-400 text-xs">{hint}</span>}
          </span>
          {recommended === value && <RecommendedTag />}
          <SelectedMark />
        </label>
      ))}
      {allowsOther && (
        <label
          className={cn(TILE, "group animate-fade-up py-0.5")}
          style={{ "--index": options.length } as CSSProperties} // React's types leave out custom properties
        >
          <input
            type="radio"
            name={name}
            aria-label="Something else"
            checked={isOther}
            onChange={() => onDraft("")}
            className="sr-only"
          />
          <span aria-hidden="true" className={KEYCAP}>
            <PiPencilSimple />
          </span>
          <input
            type="text"
            aria-label="Your own answer"
            placeholder="Something else"
            maxLength={OTHER_MAX_LENGTH}
            value={isOther ? draft : ""}
            onFocus={() => !isOther && onDraft("")}
            onChange={event => onDraft(event.target.value)}
            className={TEXT_INPUT}
          />
          <SelectedMark />
        </label>
      )}
    </div>
  );
}
