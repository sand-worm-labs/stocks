"use client";

import { PiPlus } from "react-icons/pi";

import { BRIEF_GOALS } from "@/constants/brief";

import { ChipInput } from "./ChipInput";

type GoalPickerProps = { goals: string[]; onChange: (goals: string[]) => void };

const isChosen = (goals: string[], suggestion: string) =>
  goals.some(goal => goal.toLowerCase() === suggestion.toLowerCase());

// Goals are chips like Include and Avoid, with the common ones a tap away. A full stop ends the goal's sentence in the idea and a comma
// splits the list, so neither can be part of one.
export function GoalPicker({ goals, onChange }: GoalPickerProps) {
  const write = (items: string[]) => {
    const written = items
      .flatMap(item => item.replace(/[.\n]/g, "").split(","))
      .map(item => item.trim())
      .filter(Boolean);
    onChange(written);
  };
  const suggestions = BRIEF_GOALS.filter(
    suggestion => !isChosen(goals, suggestion)
  );

  return (
    <>
      <ChipInput
        chipClassName="bg-primary/15 text-ink-100 dark:bg-primary/20"
        label="Goal"
        placeholder="+ Type your own"
        value={goals}
        onChange={write}
      />
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-ink-400 text-xs">Quick add</span>
          {suggestions.map(suggestion => (
            <button
              key={suggestion}
              type="button"
              onClick={() => write([...goals, suggestion])}
              className="border-border text-ink-200 hover:border-primary hover:text-ink-100 dark:border-border-tertiary flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs whitespace-nowrap transition-colors"
            >
              <PiPlus size={10} aria-hidden="true" />
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
