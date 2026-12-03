"use client";

import { PiCaretRight, PiListChecks, PiWarningCircle } from "react-icons/pi";
import type { ReactNode } from "react";

import { StrategyCanvas } from "@/components/Strategy/StrategyCanvas";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RULE_STATE } from "@/constants/rules";
import { countedAs, isExit, type RuleReading } from "@/lib/rules/readings";
import type { Strategy } from "@/types/strategy";

// A strategy's rules once they are confirmed: one line on the page, which opens the same diagram they were set in. Given an
// editor, they can still be changed there; without one they are only read.
export function ConfirmedRules({
  strategy,
  readings,
  editor,
}: {
  strategy: Strategy;
  readings: RuleReading[];
  editor?: ReactNode;
}) {
  const exits = readings.filter(isExit).length;
  const counted = countedAs(readings.length - exits, exits);
  const labels = readings.map(({ rule }) => rule.label);
  const unmet = readings.filter(
    ({ rule }) => rule.state === RULE_STATE.broken
  ).length;

  return (
    <Dialog>
      <DialogTrigger className="border-border-secondary bg-block-surface hover:border-primary dark:border-border-tertiary group flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors">
        <span className="bg-hover-bg text-mark flex size-9 flex-none items-center justify-center rounded-xl dark:bg-white/5">
          <PiListChecks aria-hidden="true" size={17} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] leading-[22px] font-medium">
            {counted} confirmed
          </span>
          <span className="text-ink-400 truncate text-xs">
            {labels.join(" · ")}
          </span>
        </span>
        {unmet > 0 && (
          <span className="flex flex-none items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
            <PiWarningCircle aria-hidden="true" />
            {unmet} can&apos;t be met
          </span>
        )}
        <span className="text-ink-400 group-hover:text-ink-100 flex flex-none items-center gap-1 text-sm font-medium transition-colors">
          {editor ? "Edit rules" : "View rules"}
          <PiCaretRight aria-hidden="true" size={13} />
        </span>
      </DialogTrigger>
      {/* Fades in without growing: the diagram measures itself as it opens, and a scaled one measures wrong */}
      <DialogContent className="animate-overlay max-w-[min(1100px,100%)]">
        <div className="flex flex-col gap-1">
          <DialogTitle>Your rules</DialogTitle>
          <DialogDescription>
            {editor
              ? "Changing a rule discards this research, and you confirm the rules again."
              : "Every trade is checked against them."}
          </DialogDescription>
        </div>
        {editor ?? <StrategyCanvas strategy={strategy} readings={readings} />}
      </DialogContent>
    </Dialog>
  );
}
