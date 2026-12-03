type AgentSuggestionsProps = {
  suggestions: string[];
  onPick: (message: string) => void;
};

// What the person might say next, one tap away: up to four, written by the model for where the chat stands, or none
export function AgentSuggestions({
  suggestions,
  onPick,
}: AgentSuggestionsProps) {
  if (!suggestions.length) return null;

  // On a phone they are one row to swipe, so they never push the conversation off the screen
  return (
    <div
      className="flex flex-wrap gap-2 max-lg:-mx-3 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-3 max-lg:[scrollbar-width:none]"
      aria-label="Things to ask"
    >
      {suggestions.map(suggestion => (
        <button
          key={suggestion}
          type="button"
          onClick={() => onPick(suggestion)}
          className="border-border hover:border-primary hover:bg-hover-bg dark:border-border-tertiary dark:hover:bg-sidebar-hover rounded-2xl border px-3 py-1 text-left text-xs transition-[background-color,border-color] duration-200 ease-out max-lg:flex-none max-lg:rounded-full max-lg:px-3.5 max-lg:py-2 max-lg:text-[13px]"
        >
          {suggestion}
        </button>
      ))}
    </div>
  );
}
