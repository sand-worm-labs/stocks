"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PiPlus } from "react-icons/pi";
import { toast } from "sonner";

import { ModelRules } from "@/components/Strategy/ModelRules";
import { StrategyCanvas } from "@/components/Strategy/StrategyCanvas";
import { buttonClassName } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { addable, ruleWith, withoutRule, withRule } from "@/lib/rules/edit";
import { exitsFirst } from "@/lib/rules/readings";
import { checkRules, type RuleSpec } from "@/lib/rules/spec";
import { errorMessage, saveRules } from "@/lib/strategies/client";
import type { Portfolio } from "@/types/portfolios";
import type { Strategy } from "@/types/strategy";

// Where a strategy's rules are set, until it trades: in words or in the rules diagram, one rule at a time. Nothing is set for the
// person. Each change is kept as it is made, and the page is asked for again so the button that confirms knows whether there is a budget yet.
export function RuleEditor({
  id,
  portfolio,
  strategy,
  initial,
  discardsResearch = false,
}: {
  id: string;
  portfolio: Portfolio;
  strategy: Strategy;
  initial: RuleSpec[];
  // Set when the rules were already confirmed, so the person is told what the change cost
  discardsResearch?: boolean;
}) {
  const router = useRouter();
  const [rules, setRules] = useState(initial);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"words" | "diagram">("words");
  // Rules changed from somewhere else are taken up in place: building the editor again would redraw the whole diagram. What this editor
  // saved itself comes back too, perhaps after a later change, so it is told apart and left alone.
  const kept = JSON.stringify(initial);
  const [seen, setSeen] = useState(kept);
  const [sent, setSent] = useState<string[]>([]);
  if (kept !== seen) {
    setSeen(kept);
    const own = sent.indexOf(kept);
    if (own === -1) setRules(initial);
    setSent(own === -1 ? [] : sent.slice(own + 1));
  }
  const readings = useMemo(
    () => exitsFirst(checkRules(portfolio, rules, [])),
    [portfolio, rules]
  );
  const choices = addable(rules);

  async function change(next: RuleSpec[]) {
    const before = rules;
    setRules(next);
    setSent(all => [...all, JSON.stringify(next)]);
    try {
      await saveRules(id, next);
      if (discardsResearch)
        toast.info("Research cleared. Confirm the rules to run it again");
      router.refresh();
    } catch (error) {
      setRules(before);
      toast.error("Couldn't save the rules", {
        description: errorMessage(error),
      });
    }
  }

  const set = (type: RuleSpec["type"], value: number) => {
    const rule = ruleWith(type, value);
    if (!rule) return toast.error("That number can't be used for this rule");
    return change(withRule(rules, rule));
  };

  const editing = {
    change: set,
    remove: (ruleId: number) => void change(withoutRule(rules, ruleId - 1)),
    replace: (rule: RuleSpec) => void change(withRule(rules, rule)),
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <SegmentedControl
          label="How to show the rules"
          value={view}
          onChange={setView}
          options={[
            { value: "words", label: "In words" },
            { value: "diagram", label: "Diagram" },
          ]}
        />
        {choices.length > 0 && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              className={buttonClassName({
                variant: "secondary",
                className: "h-9 gap-1.5 font-medium",
              })}
            >
              <PiPlus aria-hidden="true" size={14} />
              Add a rule
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-[min(320px,calc(100vw-2rem))] p-0"
            >
              <ul className="py-1.5">
                {choices.map(({ type, label, hint, start }) => (
                  <li key={type}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        const rule = ruleWith(type, start?.value);
                        if (rule) void change(withRule(rules, rule));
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

      {view === "words" ? (
        <ModelRules strategy={strategy} readings={readings} onRule={editing} />
      ) : (
        <StrategyCanvas
          strategy={strategy}
          readings={readings}
          onRule={editing}
        />
      )}
    </div>
  );
}
