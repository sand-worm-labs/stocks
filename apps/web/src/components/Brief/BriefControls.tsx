"use client"

import { type ReactNode, useState } from "react"
import { PiSlidersHorizontal } from "react-icons/pi"

import { buttonVariants } from "@/components/Button/Button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Slider } from "@/components/ui/slider"
import { BRIEF_BUDGETS, BRIEF_GOALS, BRIEF_HORIZONS, CUSTOM_BUDGET, MAX_LOSS } from "@/constants/brief"
import { BUDGET_OPTIONS } from "@/constants/components/brief/brief-controls"
import { cn } from "@/lib/utils"
import type { BriefChange, BriefFields } from "@/types/brief"

import { ChipInput } from "./ChipInput"

const asOptions = <T extends string>(values: readonly T[]) => values.map((value) => ({ value, label: value }))

function Field({ label, aside, children }: { label: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        {aside}
      </div>
      {children}
    </div>
  )
}

type BriefControlsProps = {
  // What the brief says right now. The controls show it, and never hold a copy of their own.
  fields: BriefFields
  onChange: (change: BriefChange) => void
}

export function BriefControls({
  fields: { goal, horizon, loss, budget, include, avoid },
  onChange,
}: BriefControlsProps) {
  const [isCustom, setIsCustom] = useState(false)
  const read = [
    goal?.value,
    horizon?.value,
    loss && `−${loss.value}%`,
    budget && `${budget.value.toLocaleString("en-US")} USDC`,
  ]
    .filter(Boolean)
    .join(" · ")
  const isPreset = budget !== undefined && (BRIEF_BUDGETS as readonly number[]).includes(budget.value)

  return (
    <Dialog>
      <DialogTrigger
        aria-label="Adjust what I read"
        className="border-mark/25 bg-mark-soft hover:border-mark/50 inline-flex max-w-full items-center gap-2 self-start rounded-full border py-1 pr-3 pl-3 text-xs transition-colors"
      >
        <span className="text-ink-400 flex-none">Read</span>
        <span className="truncate font-medium">{read || "Nothing yet"}</span>
        <PiSlidersHorizontal size={14} className="text-ink-400 flex-none" />
      </DialogTrigger>
      <DialogContent aria-label="Adjust your strategy" className="max-w-[540px] gap-6 p-6 sm:p-7">
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>Adjust</DialogTitle>
          <DialogDescription>Whatever you change is written into your idea.</DialogDescription>
        </div>
        <Field label="Goal">
          <SegmentedControl
            fullWidth
            label="Goal"
            options={asOptions(BRIEF_GOALS)}
            value={goal?.value}
            onChange={(value) => onChange({ field: "goal", value })}
          />
        </Field>
        <Field label="Horizon">
          <SegmentedControl
            fullWidth
            label="Horizon"
            options={asOptions(BRIEF_HORIZONS)}
            value={horizon?.value}
            onChange={(value) => onChange({ field: "horizon", value })}
          />
        </Field>
        <Field
          label="Loss you can live with"
          aside={
            <span
              className={cn(
                "text-2xl leading-none font-medium tabular-nums transition-colors",
                !loss && "text-ink-300 text-base"
              )}
            >
              {loss ? `−${loss.value}%` : "Not set"}
            </span>
          }
        >
          <Slider
            aria-label="Loss you can live with"
            min={0}
            max={MAX_LOSS}
            step={1}
            value={[Math.min(loss?.value ?? 0, MAX_LOSS)]}
            onValueChange={([value]) => value && onChange({ field: "loss", value })}
          />
          <p className="text-ink-400 text-xs">The backtest has to stay above this, or I&apos;ll flag it.</p>
        </Field>
        <Field label="Budget">
          <SegmentedControl
            fullWidth
            label="Budget"
            options={BUDGET_OPTIONS}
            value={isCustom || (budget && !isPreset) ? CUSTOM_BUDGET : budget ? String(budget.value) : undefined}
            onChange={(value) => {
              setIsCustom(value === CUSTOM_BUDGET)
              if (value !== CUSTOM_BUDGET) onChange({ field: "budget", value: Number(value) })
            }}
          />
          {(isCustom || (budget && !isPreset)) && (
            <div className="animate-fade-up bg-inputBg flex h-11 items-center gap-2 rounded-xl px-4 dark:bg-white/10">
              <input
                type="number"
                min={1}
                inputMode="numeric"
                aria-label="Budget in USDC"
                placeholder="Amount"
                value={budget?.value ?? ""}
                onChange={(event) =>
                  Number(event.target.value) > 0 && onChange({ field: "budget", value: Number(event.target.value) })
                }
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
              <span className="text-ink-400 text-sm font-medium">USDC</span>
            </div>
          )}
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Include">
            <ChipInput
              label="Include"
              placeholder="+ Add"
              value={include.items}
              onChange={(items) => onChange({ field: "include", items })}
            />
          </Field>
          <Field label="Avoid">
            <ChipInput
              label="Avoid"
              placeholder="+ e.g. oil, Tesla"
              value={avoid.items}
              onChange={(items) => onChange({ field: "avoid", items })}
            />
          </Field>
        </div>
        <DialogClose className={buttonVariants({ intent: "create", size: "compact", className: "w-full py-3" })}>
          Done
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
