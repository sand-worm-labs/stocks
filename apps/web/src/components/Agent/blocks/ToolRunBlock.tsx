"use client";

import type { ComponentType } from "react";
import {
  PiCircleNotch,
  PiCoins,
  PiEye,
  PiPencilSimple,
  PiWarningCircle,
} from "react-icons/pi";

import { pluralize } from "@/lib/format";
import type { AgentBlock, ToolStep } from "@/types/agent";

import { PILL } from "./SandwormRunBlock";
import { Thoughts } from "./Thoughts";

type ToolRunBlockProps = {
  block: Extract<AgentBlock, { type: "tool-run" }>;
  // The agent hasn't finished: its newest step turns until the next one lands
  isWorking?: boolean;
  // Open from the start, where watching the steps land is the point
  isStartingOpen?: boolean;
};
type Icon = ComponentType<{
  size?: number;
  className?: string;
  "aria-hidden"?: boolean;
}>;

// What a step did to the strategy: only looked at it, changed it, or moved money. The same three the MCP says each of its tools is, so a person
// can see at a glance which steps an agent took that mattered.
const KIND: Record<ToolStep["kind"], { label: string; icon: Icon }> = {
  read: { label: "Looked", icon: PiEye },
  write: { label: "Changed", icon: PiPencilSimple },
  destructive: { label: "Money", icon: PiCoins },
};

function Refusal({ text }: { text: string }) {
  return (
    <p className="text-ink-400 flex items-start gap-2 text-[13px] leading-5">
      <PiWarningCircle
        size={15}
        aria-hidden="true"
        className="text-error mt-0.5 flex-none"
      />
      <span className="[overflow-wrap:anywhere]">{text}</span>
    </p>
  );
}

type StepRowProps = { step: ToolStep; isRunning: boolean };

function StepRow({ step: { kind, text, isError }, isRunning }: StepRowProps) {
  const { label, icon: Icon } = KIND[kind];

  if (isError) {
    return (
      <li data-item className="px-3 py-1">
        <Refusal text={text} />
      </li>
    );
  }

  return (
    <li
      data-item
      className="bg-hover-bg flex items-center gap-2.5 rounded-2xl px-3 py-2 dark:bg-white/5"
    >
      {isRunning ? (
        <PiCircleNotch
          size={15}
          role="img"
          aria-label="Working"
          className="text-mark flex-none animate-spin"
        />
      ) : (
        <Icon size={15} aria-hidden className="text-mark flex-none" />
      )}
      <span className="min-w-0 flex-1 text-[12.5px] font-medium [overflow-wrap:anywhere]">
        {text}
      </span>
      <span className={PILL}>{label}</span>
    </li>
  );
}

// What an agent from outside (Claude, through the Stocks MCP) did on this strategy in one turn, a step at a time and in plain words, drawn like
// Sandworm's own agent at work so the two read as one conversation.
export function ToolRunBlock({
  block: { client, steps },
  isWorking,
  isStartingOpen,
}: ToolRunBlockProps) {
  const refused = steps.filter(step => step.isError);
  // Said on the shut line: money moving is never something to go looking for
  const hasMovedMoney = steps.some(
    step => step.kind === "destructive" && !step.isError
  );
  const latest = isWorking ? steps.at(-1)?.text : undefined;

  const title = (
    <span>
      Your agent
      {client && (
        <span className="text-ink-400 ml-1 font-normal">through {client}</span>
      )}
    </span>
  );
  const progress = (
    <>
      <span className="text-ink-400 min-w-0 truncate">
        {latest ?? pluralize(steps.length, "step")}
      </span>
      {hasMovedMoney && (
        <span className="bg-mark-soft flex-none rounded-full px-2 py-0.5 text-[11px] font-medium">
          Moved money
        </span>
      )}
    </>
  );

  return (
    <section data-block aria-label="Your agent at work" className="w-full">
      <Thoughts
        title={title}
        aside={progress}
        isStartingOpen={isStartingOpen}
        whenShut={refused.map((step, index) => (
          <Refusal key={index} text={step.text} />
        ))}
      >
        <ol className="flex flex-col gap-1.5">
          {steps.map((step, index) => (
            <StepRow
              key={index}
              step={step}
              isRunning={Boolean(isWorking) && index === steps.length - 1}
            />
          ))}
        </ol>
      </Thoughts>
    </section>
  );
}
