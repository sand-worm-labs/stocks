import { PiArrowBendDownRight } from "react-icons/pi";

import type { ComposerAction } from "@/types/agent";

const MOST_CARDS = 3;

type AgentSuggestionsProps = {
  suggestions: string[];
  // What this step of the strategy can always ask for, offered while nothing else is suggested
  actions?: readonly ComposerAction[];
  onPick: (message: string) => void;
};

// What the person might say next, one tap away
export function AgentSuggestions({
  suggestions,
  actions = [],
  onPick,
}: AgentSuggestionsProps) {
  const written = suggestions.map(text => ({ label: text, message: text }));
  const cards = (written.length ? written : actions).slice(0, MOST_CARDS);
  if (!cards.length) return null;

  return (
    <div className="flex flex-wrap gap-2" aria-label="Things to ask">
      {cards.map(({ label, message }) => (
        <button
          key={label}
          type="button"
          onClick={() => onPick(message)}
          className="bg-hover-bg hover:bg-mark-soft flex min-w-[8.5rem] flex-1 flex-col justify-between gap-2 rounded-2xl p-3 text-left text-[13px] leading-5 transition-colors dark:bg-white/5"
        >
          {label}
          <PiArrowBendDownRight aria-hidden="true" className="text-ink-400" />
        </button>
      ))}
    </div>
  );
}
