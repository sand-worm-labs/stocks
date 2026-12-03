import { OTHER_MAX_LENGTH } from "@/lib/agent/questions";
import type { QuestionOption } from "@/types/agent";

import { RecommendedTag } from "./RecommendedTag";
import { ROW, TEXT_INPUT } from "./styles";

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
    <div role="radiogroup" className="flex flex-col gap-1">
      {options.map(({ value, label, hint }) => (
        <label key={value} className={ROW}>
          <input
            type="radio"
            name={name}
            checked={draft === value}
            onChange={() => onDraft(value)}
            className="accent-mark flex-none"
          />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[13px] font-medium">{label}</span>
            {hint && <span className="text-ink-400 text-xs">{hint}</span>}
          </span>
          {recommended === value && <RecommendedTag />}
        </label>
      ))}
      {allowsOther && (
        <label className={ROW}>
          <input
            type="radio"
            name={name}
            aria-label="Something else"
            checked={isOther}
            onChange={() => onDraft("")}
            className="accent-mark flex-none"
          />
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
        </label>
      )}
    </div>
  );
}
