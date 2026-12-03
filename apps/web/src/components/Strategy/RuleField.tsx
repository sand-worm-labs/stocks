"use client";

import { useState } from "react";

import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import { cn } from "@/lib/utils";

const UNIT_FIRST = new Set(["$"]);
const COIN_UNIT = "USDC";
const asNumber = (text: string) => Number(text.replaceAll(",", "").trim());

// The number a rule is set by, in the rule's own place in the diagram. It counts when the person leaves the box or presses Enter, so a rule is
// never saved half typed, and a number that can't be that rule's puts the old one back.
export function RuleField({
  value,
  unit,
  label,
  onCommit,
}: {
  value: number;
  unit: string;
  label: string;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const next = asNumber(draft);
    if (draft.trim() === "" || !Number.isFinite(next) || next <= 0)
      return setDraft(String(value));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <label className="nodrag nopan bg-hover-bg focus-within:ring-mark flex flex-none items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[13px] font-medium tabular-nums focus-within:ring-1 dark:bg-white/10">
      {unit === COIN_UNIT && <UsdcMark className="size-4" />}
      {UNIT_FIRST.has(unit) && <span className="text-ink-400">{unit}</span>}
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={draft}
        onChange={event => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={event => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(String(value));
            event.currentTarget.blur();
          }
        }}
        className={cn(
          "bg-transparent text-right outline-none",
          String(value).length > 5 ? "w-20" : "w-14"
        )}
      />
      {!UNIT_FIRST.has(unit) && unit !== COIN_UNIT && (
        <span className="text-ink-400">{unit}</span>
      )}
    </label>
  );
}
