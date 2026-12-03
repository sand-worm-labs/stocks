"use client";

import { useState } from "react";

import { Pill } from "@/components/ui/pill";

// How many chips show before the rest fold into "+N". A long list would otherwise push the panel off the screen.
const VISIBLE_CHIPS = 3;

type ChipInputProps = {
  label: string;
  placeholder: string;
  value: string[];
  onChange: (value: string[]) => void;
  // Colours the chips, so a list of what to take in reads differently from a list of what to leave out
  chipClassName?: string;
};

export function ChipInput({
  label,
  placeholder,
  value,
  onChange,
  chipClassName,
}: ChipInputProps) {
  const [draft, setDraft] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const hidden = isExpanded ? 0 : Math.max(value.length - VISIBLE_CHIPS, 0);
  const shown = value.slice(0, value.length - hidden);

  const add = () => {
    const item = draft.trim();
    if (
      item &&
      !value.some(other => other.toLowerCase() === item.toLowerCase())
    )
      onChange([...value, item]);
    setDraft("");
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map(item => (
        <Pill
          key={item}
          title={item}
          className={chipClassName}
          onRemove={() => onChange(value.filter(other => other !== item))}
        >
          {item}
        </Pill>
      ))}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          aria-label={`Show ${hidden} more`}
          className="bg-hover-bg text-ink-200 hover:text-ink-100 rounded-[5px] px-2 py-1 text-xs leading-none font-medium transition-colors dark:bg-white/10"
        >
          +{hidden}
        </button>
      )}
      {isExpanded && value.length > VISIBLE_CHIPS && (
        <button
          type="button"
          onClick={() => setIsExpanded(false)}
          className="text-ink-400 hover:text-ink-100 text-xs transition-colors"
        >
          Show less
        </button>
      )}
      <input
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={add}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          }
        }}
        className="border-border placeholder:text-ink-400 focus:border-primary dark:border-border-tertiary h-[26px] w-36 rounded-[5px] border border-dashed bg-transparent px-2 text-xs transition-colors outline-none"
      />
    </div>
  );
}
