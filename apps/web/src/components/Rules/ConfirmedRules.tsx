"use client";

import { PiWarningCircle } from "react-icons/pi";

import { StrategyCanvas } from "@/components/Strategy/StrategyCanvas";
import { RULE_STATE } from "@/constants/rules";
import { describeCounts, isExit, type RuleReading } from "@/lib/rules/readings";
import type { Strategy } from "@/types/strategy";

// A strategy's rules once they are confirmed: the diagram they were set in, with every rule and where it stands. It is only read here;
// a change is asked for in the chat.
export function ConfirmedRules({
  strategy,
  readings,
}: {
  strategy: Strategy;
  readings: RuleReading[];
}) {
  const exits = readings.filter(isExit).length;
  const counted = describeCounts(readings.length - exits, exits);
  const unmet = readings.filter(
    ({ rule }) => rule.state === RULE_STATE.broken
  ).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-sm font-medium">{counted} confirmed</p>
        {unmet > 0 && (
          <p className="flex items-center gap-1 text-sm font-medium text-red-700 dark:text-red-400">
            <PiWarningCircle aria-hidden="true" />
            {unmet} can&apos;t be met
          </p>
        )}
      </div>
      <StrategyCanvas strategy={strategy} readings={readings} />
    </div>
  );
}
