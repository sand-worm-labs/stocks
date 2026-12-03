"use client";

import { useState } from "react";

import { HORIZON_UNIT_OPTIONS } from "@/constants/components/brief/brief-controls";
import { DAYS_PER } from "@/lib/brief/customHorizon";
import { cn } from "@/lib/utils";
import type { HorizonUnit } from "@/types/brief";

type CustomHorizonProps = {
  // What the brief says, if it says a length of time
  current?: { amount: number; unit: HorizonUnit };
  onChange: (amount: number, unit: HorizonUnit) => void;
};

const DAY = 86_400_000;
const toInputDate = (date: Date) => date.toISOString().slice(0, 10);

// A length of time (a number and its unit) or the day it should end. A date is written as the days until it, so the brief has one way to say it.
export function CustomHorizon({ current, onChange }: CustomHorizonProps) {
  // What is being typed, so the box can be emptied while the brief keeps its last words
  const [amountDraft, setAmountDraft] = useState<string>();
  const [unitDraft, setUnitDraft] = useState<HorizonUnit>("week");
  const unit = current?.unit ?? unitDraft;
  const amount = amountDraft ?? current?.amount ?? "";
  const today = toInputDate(new Date());
  const ends = current
    ? toInputDate(
        new Date(Date.now() + current.amount * DAYS_PER[current.unit] * DAY)
      )
    : "";

  return (
    <div className="animate-fade-up flex flex-wrap items-center gap-2">
      <div className="bg-block-surface border-border-secondary focus-within:border-ink-300 flex h-9 min-w-0 flex-1 items-center rounded-lg border transition-colors dark:bg-white/10">
        <input
          type="number"
          min={1}
          inputMode="decimal"
          aria-label="How long"
          placeholder="1"
          value={amount}
          onChange={event => {
            setAmountDraft(event.target.value);
            const next = Number(event.target.value);
            if (next > 0) onChange(next, unit);
          }}
          className="w-14 flex-none bg-transparent px-3 text-sm outline-none"
        />
        <span
          aria-hidden="true"
          className="bg-border-secondary h-4 w-px flex-none"
        />
        <div
          role="radiogroup"
          aria-label="Unit of time"
          className="flex flex-1 gap-0.5 p-0.5"
        >
          {HORIZON_UNIT_OPTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === unit}
              onClick={() => {
                setUnitDraft(value);
                onChange(Number(amount) || 1, value);
              }}
              className={cn(
                "flex-1 rounded-md px-1 py-1 text-xs capitalize transition-colors outline-none",
                value === unit
                  ? "bg-hover-bg text-ink-100 font-medium dark:bg-white/15"
                  : "text-ink-400 hover:text-ink-100"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <input
        type="date"
        min={today}
        aria-label="Or an end date"
        value={ends}
        onChange={event => {
          const days = Math.ceil(
            (new Date(event.target.value).getTime() - Date.now()) / DAY
          );
          if (days < 1) return;
          setAmountDraft(undefined);
          setUnitDraft("day");
          onChange(days, "day");
        }}
        className="bg-block-surface border-border-secondary text-ink-200 focus:border-ink-300 h-9 w-full rounded-lg border px-3 text-sm transition-colors outline-none sm:w-36 dark:bg-white/10"
      />
    </div>
  );
}
