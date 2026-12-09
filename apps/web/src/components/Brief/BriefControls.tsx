"use client";

import { type CSSProperties, type ReactNode, useState } from "react";
import {
  PiArrowsInLineVertical,
  PiArrowsOutLineVertical,
  PiCaretDown,
  PiSlidersHorizontal,
} from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { Tooltip } from "@/components/Tooltip/Tooltip";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Slider } from "@/components/ui/slider";
import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import {
  BRIEF_BUDGETS,
  CUSTOM_BUDGET,
  CUSTOM_HORIZON,
  MAX_LOSS,
} from "@/constants/brief";
import {
  BUDGET_OPTIONS,
  HORIZON_OPTIONS,
} from "@/constants/components/brief/brief-controls";
import { readCustomHorizon } from "@/lib/brief/customHorizon";
import { getLossColor, getLossInk } from "@/lib/brief/loss-tone";
import { cn } from "@/lib/utils";
import type { BriefChange, BriefFields } from "@/types/brief";

import { ChipInput } from "./ChipInput";
import { CustomHorizon } from "./CustomHorizon";
import { GoalPicker } from "./GoalPicker";

const SECTIONS = [
  "goal",
  "horizon",
  "loss",
  "budget",
  "include",
  "avoid",
] as const;
type SectionId = (typeof SECTIONS)[number];

type FieldProps = {
  label: string;
  // What it is set to now, shown while it is shut
  summary: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
};

// One section of the panel. Only one is open at a time, so the panel stays short however much it has.
function Field({ label, summary, isOpen, onToggle, children }: FieldProps) {
  return (
    <div className="border-border-secondary bg-inputBg/60 rounded-xl border dark:bg-white/[0.03]">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left outline-none"
      >
        <span className="text-ink-200 flex-none text-xs font-medium tracking-wide uppercase">
          {label}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          {!isOpen && (
            <span className="text-ink-100 truncate text-sm font-medium">
              {summary}
            </span>
          )}
          <PiCaretDown
            size={14}
            aria-hidden="true"
            className={cn(
              "text-ink-400 flex-none transition-transform duration-200",
              isOpen && "rotate-180"
            )}
          />
        </span>
      </button>
      {isOpen && (
        <div className="animate-fade-up flex flex-col gap-2 px-3 pb-3">
          {children}
        </div>
      )}
    </div>
  );
}

type BriefControlsProps = {
  // What the brief says right now. The controls show it, and never hold a copy of their own.
  fields: BriefFields;
  onChange: (change: BriefChange) => void;
};

export function BriefControls({
  fields: { goals, horizon, loss, budget, include, avoid },
  onChange,
}: BriefControlsProps) {
  const [isCustom, setIsCustom] = useState(false);
  const [open, setOpen] = useState<SectionId[]>(["goal"]);
  const [isCustomHorizon, setIsCustomHorizon] = useState(false);
  // The slider's own value while it is held, so the number follows the thumb without waiting for the brief to be re-read
  const [draggedLoss, setDraggedLoss] = useState<number>();
  const shownLoss = draggedLoss ?? loss?.value;
  const color = getLossColor(shownLoss ?? 0);
  const customHorizon = horizon ? readCustomHorizon(horizon.phrase) : undefined;
  const showCustomHorizon = isCustomHorizon || !!customHorizon;
  const readParts = [
    goals.join(", ") && <span key="goals">{goals.join(", ")}</span>,
    horizon?.value && <span key="horizon">{horizon.value}</span>,
    loss && (
      <span key="loss" style={{ color: getLossInk(loss.value) }}>
        −{loss.value}%
      </span>
    ),
  ].filter(Boolean);
  const toggle = (id: SectionId) => () =>
    setOpen(current => {
      if (current.includes(id)) return current.filter(item => item !== id);
      return [...current, id];
    });
  const isAllOpen = open.length === SECTIONS.length;
  const toggleAll = () => setOpen(isAllOpen ? [] : [...SECTIONS]);
  const joinItems = (items: string[]) => items.join(", ") || "None";
  const isPreset =
    budget !== undefined &&
    (BRIEF_BUDGETS as readonly number[]).includes(budget.value);

  return (
    <Dialog>
      <DialogTrigger className="border-border bg-block-surface hover:border-ink-300 dark:border-border-tertiary inline-flex max-w-full items-center gap-2 self-start rounded-full border py-1 pr-3 pl-3 text-xs transition-colors">
        <span className="text-ink-400 flex-none">Read</span>
        <span className="truncate font-medium">
          {readParts.length
            ? readParts.flatMap((part, index) =>
                index ? [" · ", part] : [part]
              )
            : budget
              ? ""
              : "Nothing yet"}
        </span>
        {budget && (
          <span className="flex flex-none items-center gap-1 font-medium tabular-nums">
            <UsdcMark className="size-3.5" />
            {budget.value.toLocaleString("en-US")}
          </span>
        )}
        <PiSlidersHorizontal
          size={14}
          aria-hidden="true"
          className="text-ink-400 flex-none"
        />
        {/* The name is what is shown, which voice control says, with what the button does added to it */}
        <span className="sr-only">Adjust what I read</span>
      </DialogTrigger>
      <DialogContent
        aria-label="Adjust your strategy"
        className="max-h-[calc(100dvh-2rem)] max-w-[500px] gap-2 overflow-y-auto p-4 sm:p-5"
      >
        <div className="flex items-center gap-3 pr-8 pb-1">
          <span className="bg-hover-bg text-ink-200 flex size-8 flex-none items-center justify-center rounded-lg dark:bg-white/10">
            <PiSlidersHorizontal size={16} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-0.5">
            <DialogTitle>Adjust</DialogTitle>
            <DialogDescription>
              Whatever you change is written into your idea.
            </DialogDescription>
          </div>
        </div>
        <Field
          label="Goal"
          summary={goals.join(", ") || "Not set"}
          isOpen={open.includes("goal")}
          onToggle={toggle("goal")}
        >
          <GoalPicker
            goals={goals}
            onChange={items => onChange({ field: "goals", items })}
          />
        </Field>
        <Field
          label="Horizon"
          summary={
            (customHorizon ? horizon?.phrase : horizon?.value) ?? "Not set"
          }
          isOpen={open.includes("horizon")}
          onToggle={toggle("horizon")}
        >
          <SegmentedControl
            fullWidth
            label="Horizon"
            options={HORIZON_OPTIONS}
            value={showCustomHorizon ? CUSTOM_HORIZON : horizon?.value}
            onChange={value => {
              setIsCustomHorizon(value === CUSTOM_HORIZON);
              if (value !== CUSTOM_HORIZON)
                onChange({ field: "horizon", value });
            }}
          />
          {showCustomHorizon && (
            <CustomHorizon
              current={customHorizon}
              onChange={(amount, unit) =>
                onChange({ field: "horizon-custom", amount, unit })
              }
            />
          )}
        </Field>
        <Field
          label="Loss you can live with"
          summary={
            loss ? (
              <span style={{ color: getLossInk(loss.value) }}>
                −{loss.value}%
              </span>
            ) : (
              "Not set"
            )
          }
          isOpen={open.includes("loss")}
          onToggle={toggle("loss")}
        >
          <div
            className="flex items-center gap-4 pt-7"
            style={{ "--loss": color } as CSSProperties}
          >
            <Slider
              aria-label="Loss you can live with"
              min={0}
              max={MAX_LOSS}
              step={1}
              rangeClassName="bg-[var(--loss)]"
              thumbClassName="border-[var(--loss)]"
              valueLabel={shownLoss ? `−${shownLoss}%` : undefined}
              value={[Math.min(shownLoss ?? 0, MAX_LOSS)]}
              onValueChange={([value]) => {
                if (value === undefined) return;
                setDraggedLoss(value);
                if (value > 0) onChange({ field: "loss", value });
              }}
              onValueCommit={() => setDraggedLoss(undefined)}
            />
            <span
              style={shownLoss ? { color } : undefined}
              className={cn(
                "w-20 flex-none text-right text-2xl leading-none font-semibold tabular-nums",
                !shownLoss && "text-ink-400"
              )}
            >
              {shownLoss ? `−${shownLoss}%` : "—"}
            </span>
          </div>
          <p className="text-ink-400 text-xs">
            The backtest has to stay above{" "}
            {shownLoss ? (
              <span
                className="font-medium"
                style={{ color: getLossInk(shownLoss) }}
              >
                −{shownLoss}%
              </span>
            ) : (
              "this"
            )}
            , or I&apos;ll flag it.
          </p>
        </Field>
        <Field
          label="Budget"
          summary={
            budget ? `${budget.value.toLocaleString("en-US")} USDC` : "Not set"
          }
          isOpen={open.includes("budget")}
          onToggle={toggle("budget")}
        >
          <SegmentedControl
            fullWidth
            label="Budget"
            options={BUDGET_OPTIONS}
            value={
              isCustom || (budget && !isPreset)
                ? CUSTOM_BUDGET
                : budget
                  ? String(budget.value)
                  : undefined
            }
            onChange={value => {
              setIsCustom(value === CUSTOM_BUDGET);
              if (value !== CUSTOM_BUDGET)
                onChange({ field: "budget", value: Number(value) });
            }}
          />
          {(isCustom || (budget && !isPreset)) && (
            <div className="animate-fade-up bg-block-surface border-border-secondary focus-within:border-ink-300 flex h-9 items-center gap-2 rounded-lg border px-3 transition-colors dark:bg-white/10">
              <UsdcMark className="size-5" />
              <input
                type="number"
                min={1}
                inputMode="numeric"
                aria-label="Budget in USDC"
                placeholder="Amount"
                value={budget?.value ?? ""}
                onChange={event =>
                  Number(event.target.value) > 0 &&
                  onChange({
                    field: "budget",
                    value: Number(event.target.value),
                  })
                }
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
              <span className="text-ink-400 text-sm font-medium">USDC</span>
            </div>
          )}
        </Field>
        <Field
          label="Include"
          summary={joinItems(include.items)}
          isOpen={open.includes("include")}
          onToggle={toggle("include")}
        >
          <ChipInput
            chipClassName="bg-success/15 text-ink-100 dark:bg-success/20"
            label="Include"
            placeholder="+ Add"
            value={include.items}
            onChange={items => onChange({ field: "include", items })}
          />
        </Field>
        <Field
          label="Avoid"
          summary={joinItems(avoid.items)}
          isOpen={open.includes("avoid")}
          onToggle={toggle("avoid")}
        >
          <ChipInput
            chipClassName="bg-warning/15 text-ink-100 dark:bg-warning/20"
            label="Avoid"
            placeholder="+ e.g. oil, Tesla"
            value={avoid.items}
            onChange={items => onChange({ field: "avoid", items })}
          />
        </Field>
        <div className="mt-1 flex items-center gap-2">
          <DialogClose
            className={buttonVariants({
              intent: "dark",
              size: "compact",
              className: "flex-1 rounded-xl py-2.5",
            })}
          >
            Done
          </DialogClose>
          <Tooltip title={isAllOpen ? "Collapse all" : "Expand all"} side="top">
            <button
              type="button"
              onClick={toggleAll}
              aria-label={
                isAllOpen ? "Collapse all sections" : "Expand all sections"
              }
              className="border-border text-ink-300 hover:text-ink-100 hover:bg-hover-bg dark:border-border-tertiary flex size-10 flex-none items-center justify-center rounded-xl border transition-colors dark:hover:bg-white/10"
            >
              {isAllOpen ? (
                <PiArrowsInLineVertical size={16} aria-hidden="true" />
              ) : (
                <PiArrowsOutLineVertical size={16} aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        </div>
      </DialogContent>
    </Dialog>
  );
}
