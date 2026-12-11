import { PiCheck, PiTrash, PiX } from "react-icons/pi";

import { RULE_STATE, RULE_TYPE } from "@/constants/rules";
import { TONE_TILE_CLASSNAME } from "@/constants/tone";
import { getField } from "@/lib/rules/edit";
import { isExitRule } from "@/lib/rules/readings";
import { explainRule, toSpec } from "@/lib/rules/spec";
import type { Step } from "@/lib/strategy/explain";
import { cn } from "@/lib/utils";
import type { Rule } from "@/types/rules";

import { LEADS } from "./leads";
import { RuleField } from "./RuleField";
import { ScheduleField } from "./ScheduleField";
import type { RuleEditing } from "./StrategyCanvas";

const LEAD =
  "flex-none rounded-md px-1.5 py-0.5 text-[11px] font-medium tracking-wide uppercase";

const WORD = cn(LEAD, "w-[5.5rem] text-center");

const BLOCK_WORD = {
  asset: "Stock",
  cash: "Cash",
  filter: "Filter",
  group: "Split",
  rebalance: "Rebalance",
} as const;

const SHARE =
  "bg-hover-bg text-ink-100 normal-case tabular-nums dark:bg-white/10";

const RULE = "border-border-secondary dark:border-border-tertiary border-b";

const ROW = "flex items-baseline gap-2.5 py-1.5 text-[15px] leading-6";

const capitalizeFirst = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

// Given `onRule`, the rule is set on its own line, with the same controls the diagram has
export function RuleLine({
  rule,
  onRule,
}: {
  rule: Rule;
  onRule?: RuleEditing;
}) {
  const spec = toSpec(rule);
  const { lead, text } = spec
    ? explainRule(spec)
    : { lead: "Always" as const, text: rule.label };
  const holds = rule.state === RULE_STATE.holds;
  // An exit is watched, and past its line it sells; it is not held to a line the way a limit is
  const exit = isExitRule(rule);
  const field = spec && getField(spec);
  const schedule = spec?.type === RULE_TYPE.schedule ? spec : undefined;

  return (
    <li className={cn(RULE, ROW, "flex-wrap py-3")}>
      <span className={cn(WORD, LEADS[lead].className)}>{lead}</span>
      <span className="flex-1">{capitalizeFirst(text)}</span>
      {spec && field && onRule && (
        <RuleField
          key={field.value}
          value={field.value}
          unit={field.unit}
          label={`${rule.label}, set by`}
          onCommit={value => onRule.change(spec.type, value)}
        />
      )}
      {schedule && onRule && (
        <ScheduleField rule={schedule} onCommit={onRule.replace} />
      )}
      <span
        className={cn(
          "inline-flex flex-none items-center gap-1 text-xs font-medium",
          holds ? "text-emerald-700 dark:text-emerald-400" : "text-error"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-4 items-center justify-center rounded-full",
            holds ? TONE_TILE_CLASSNAME.positive : TONE_TILE_CLASSNAME.negative
          )}
        >
          {holds ? <PiCheck size={10} /> : <PiX size={10} />}
        </span>
        {exit ? (holds ? "Watching" : "Sell now") : holds ? "Holds" : "Broken"}
      </span>
      {onRule && (
        <button
          type="button"
          aria-label={`Remove ${rule.label}`}
          onClick={() => onRule.remove(rule.id)}
          className="text-ink-400 flex size-6 flex-none items-center justify-center self-center rounded-md transition hover:bg-red-500/10 hover:text-red-600"
        >
          <PiTrash aria-hidden="true" size={14} />
        </button>
      )}
    </li>
  );
}

// Where the next rule will land, while the AI is still writing
export function RuleSlot() {
  return (
    <li aria-hidden="true" className={cn(RULE, ROW, "items-center py-3")}>
      <span className="skeleton h-5 w-[5.5rem] flex-none rounded-md" />
      <span className="skeleton h-3.5 w-full max-w-64 rounded" />
    </li>
  );
}

export function StepLine({
  step,
  standalone = false,
}: {
  step: Step;
  standalone?: boolean;
}) {
  const { depth, kind, block, text, share } = step;
  const word =
    kind === "if"
      ? "If"
      : kind === "then"
        ? "Then"
        : kind === "else"
          ? "Otherwise"
          : undefined;
  const kindWord = block ? BLOCK_WORD[block] : undefined;
  // Lifted out of its list, a line no longer introduces one that follows it
  const said = standalone ? text.replace(/:$/, ".") : text;

  return (
    // The line runs the full width, so the indent is set on what is inside it
    <li className={RULE}>
      <div
        style={{ marginLeft: `calc(${depth} * var(--indent))` }}
        className={cn(
          ROW,
          // A phone has less room to give each level
          "py-2.5 [--indent:14px] sm:[--indent:22px]",
          depth > 0 &&
            "border-border-secondary dark:border-border-tertiary border-l pl-3.5"
        )}
      >
        {word && (
          <span className={cn(WORD, LEADS[word].className)}>{word}</span>
        )}
        {kindWord && (
          <span className={cn(WORD, LEADS[kindWord].className)}>
            {kindWord}
          </span>
        )}
        {share && <span className={cn(LEAD, SHARE)}>{share}</span>}
        {said && (
          <span
            className={cn(
              "min-w-0 [overflow-wrap:anywhere]",
              (kind === "split" || kind === "keep") && "font-medium"
            )}
          >
            {capitalizeFirst(said)}
          </span>
        )}
      </div>
    </li>
  );
}
