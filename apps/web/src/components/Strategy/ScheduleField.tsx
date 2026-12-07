"use client";

import { useState } from "react";
import { PiCaretDown } from "react-icons/pi";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RULE_TYPE } from "@/constants/rules";
import {
  describeDays,
  getToday,
  MONTHS,
  type Period,
  type TradingDays,
  WEEKDAYS,
} from "@/lib/rules/trading-days";
import { cn } from "@/lib/utils";

const PERIODS: { value: Period; label: string; many: string }[] = [
  { value: "day", label: "Day", many: "days" },
  { value: "week", label: "Week", many: "weeks" },
  { value: "month", label: "Month", many: "months" },
  { value: "quarter", label: "Quarter", many: "quarters" },
  { value: "year", label: "Year", many: "years" },
];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const SELECT =
  "bg-hover-bg h-8 rounded-md px-2 text-sm outline-none dark:bg-white/10";

type Draft = {
  every: Period;
  interval: number;
  weekdays: number[];
  day: number;
  month: number;
};

const draftOf = (rule: TradingDays): Draft => ({
  every: rule.every,
  interval: rule.interval ?? 1,
  weekdays: rule.weekdays ?? [1],
  day: rule.day ?? 1,
  month: rule.month ?? 1,
});

// Only what the chosen period uses is kept, so a weekday picked and then left behind never reaches the rule
function toScheduleRule(
  { every, interval, weekdays, day, month }: Draft,
  from: string
): TradingDays {
  return {
    type: RULE_TYPE.schedule,
    every,
    ...(interval > 1 ? { interval } : {}),
    ...(every === "week"
      ? { weekdays: [...weekdays].sort((first, second) => first - second) }
      : {}),
    ...(every === "month" || every === "quarter" || every === "year"
      ? { day }
      : {}),
    ...(every === "year" ? { month } : {}),
    ...(interval > 1 ? { from } : {}),
  };
}

// The days a trading-days rule allows, set in its own place in the diagram. Nothing is saved until the person says so, so a rule is never
// kept half chosen.
export function ScheduleField({
  rule,
  onCommit,
}: {
  rule: TradingDays;
  onCommit: (rule: TradingDays) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => draftOf(rule));
  const set = (change: Partial<Draft>) =>
    setDraft(before => ({ ...before, ...change }));
  const isComplete = draft.every !== "week" || draft.weekdays.length > 0;

  const show = (next: boolean) => {
    if (next) setDraft(draftOf(rule));
    setOpen(next);
  };
  const save = () => {
    setOpen(false);
    // An existing rule that counts "every second one" keeps the date it was counting from
    onCommit(toScheduleRule(draft, rule.from ?? getToday(new Date())));
  };
  const toggle = (weekday: number) =>
    set({
      weekdays: draft.weekdays.includes(weekday)
        ? draft.weekdays.filter(one => one !== weekday)
        : [...draft.weekdays, weekday],
    });

  return (
    <Popover open={open} onOpenChange={show}>
      <PopoverTrigger
        aria-label="Change the trading days"
        className="nodrag nopan bg-hover-bg flex flex-none items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-medium dark:bg-white/10"
      >
        Change
        <PiCaretDown aria-hidden="true" size={11} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-[min(340px,calc(100vw-2rem))] flex-col gap-3 p-4 text-sm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span>Every</span>
          <input
            type="number"
            min={1}
            max={52}
            aria-label="How many"
            value={draft.interval}
            onChange={event =>
              set({
                interval: Math.min(
                  52,
                  Math.max(1, Math.trunc(Number(event.target.value)) || 1)
                ),
              })
            }
            className={cn(SELECT, "w-16")}
          />
          <select
            aria-label="Period"
            value={draft.every}
            onChange={event => set({ every: event.target.value as Period })}
            className={SELECT}
          >
            {PERIODS.map(({ value, label, many }) => (
              <option key={value} value={value}>
                {draft.interval > 1 ? many : label.toLowerCase()}
              </option>
            ))}
          </select>
        </div>

        {draft.every === "week" && (
          <div
            role="group"
            aria-label="Weekdays"
            className="flex flex-wrap gap-1.5"
          >
            {WEEKDAYS.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-label={name}
                aria-pressed={draft.weekdays.includes(i + 1)}
                onClick={() => toggle(i + 1)}
                className={cn(
                  "border-border-secondary dark:border-border-tertiary h-8 w-10 rounded-md border text-xs font-medium",
                  draft.weekdays.includes(i + 1) &&
                    "border-mark bg-mark/10 text-ink-100"
                )}
              >
                {name.slice(0, 3)}
              </button>
            ))}
          </div>
        )}

        {(draft.every === "month" ||
          draft.every === "quarter" ||
          draft.every === "year") && (
          <div className="flex flex-wrap items-center gap-2">
            <span>On day</span>
            <select
              aria-label="Day of the month"
              value={draft.day}
              onChange={event => set({ day: Number(event.target.value) })}
              className={SELECT}
            >
              {DAYS.map(day => (
                <option key={day} value={day}>
                  {day === 31 ? "31 (last)" : day}
                </option>
              ))}
            </select>
            {draft.every === "year" && (
              <select
                aria-label="Month"
                value={draft.month}
                onChange={event => set({ month: Number(event.target.value) })}
                className={SELECT}
              >
                {MONTHS.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            {draft.every === "quarter" && (
              <span className="text-ink-400">of Jan, Apr, Jul and Oct</span>
            )}
          </div>
        )}

        <p className="text-ink-400 text-xs">
          {isComplete
            ? `Buys ${describeDays(toScheduleRule(draft, rule.from ?? getToday(new Date())))}, New York time. Selling is never held back.`
            : "Pick at least one weekday."}
        </p>
        <button
          type="button"
          disabled={!isComplete}
          onClick={save}
          className="border-border-secondary hover:bg-hover-bg dark:border-border-tertiary h-9 rounded-lg border text-sm font-medium disabled:opacity-50"
        >
          Save
        </button>
      </PopoverContent>
    </Popover>
  );
}
