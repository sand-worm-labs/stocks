"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { PiPlus } from "react-icons/pi"
import { toast } from "sonner"

import { StrategyCanvas } from "@/components/Strategy/StrategyCanvas"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { addable, hasBudget, ruleWith, withoutRule, withRule } from "@/lib/rules/edit"
import { exitsFirst } from "@/lib/rules/readings"
import { checkRules, type RuleSpec } from "@/lib/rules/spec"
import { errorMessage, saveRules } from "@/lib/strategies/client"
import type { Portfolio } from "@/types/portfolios"
import type { Strategy } from "@/types/strategy"

// Where a strategy's rules are set, before they are confirmed: in the rules diagram, one rule at a time. Nothing is set for the person. Each
// change is kept as it is made, and the page is asked for again so the button that confirms knows whether there is a budget yet.
export function RuleEditor({
  id,
  portfolio,
  strategy,
  initial,
  note,
}: {
  id: string
  portfolio: Portfolio
  strategy: Strategy
  initial: RuleSpec[]
  note?: string
}) {
  const router = useRouter()
  const [rules, setRules] = useState(initial)
  const [open, setOpen] = useState(false)
  const readings = useMemo(() => exitsFirst(checkRules(portfolio, rules, [])), [portfolio, rules])
  const choices = addable(rules)

  async function change(next: RuleSpec[]) {
    const before = rules
    setRules(next)
    try {
      await saveRules(id, next)
      router.refresh()
    } catch (error) {
      setRules(before)
      toast.error("Couldn't save the rules", { description: errorMessage(error) })
    }
  }

  const set = (type: RuleSpec["type"], value: number) => {
    const rule = ruleWith(type, value)
    if (!rule) return toast.error("That number can't be used for this rule")
    return change(withRule(rules, rule))
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-ink-400 text-sm">
            {rules.length
              ? "Change a number where it sits in the diagram."
              : "No rules yet. Nothing is assumed for you: add the ones you want."}
            {!hasBudget(rules) && <span className="text-ink-100"> Start with a budget.</span>}
          </p>
          {note && <p className="text-ink-400 text-xs">{note}</p>}
        </div>
        {choices.length > 0 && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger className="border-border-secondary hover:bg-hover-bg dark:border-border-tertiary flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors">
              <PiPlus aria-hidden="true" size={14} />
              Add a rule
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(320px,calc(100vw-2rem))] p-0">
              <ul className="py-1.5">
                {choices.map(({ type, label, hint, start }) => (
                  <li key={type}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        const rule = ruleWith(type, start?.value)
                        if (rule) void change(withRule(rules, rule))
                      }}
                      className="hover:bg-hover-bg flex w-full flex-col px-4 py-2 text-left text-sm"
                    >
                      <span className="font-medium">{label}</span>
                      <span className="text-ink-400 text-xs">{hint}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <StrategyCanvas
        strategy={strategy}
        readings={readings}
        onRule={{ change: set, remove: (type) => void change(withoutRule(rules, type)) }}
      />
    </div>
  )
}
