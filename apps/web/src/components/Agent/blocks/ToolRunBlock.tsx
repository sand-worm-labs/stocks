"use client";

import type { ComponentType } from "react";
import {
  PiCircleNotch,
  PiCoins,
  PiEye,
  PiPencilSimple,
  PiWarningCircle,
} from "react-icons/pi";

import type { AgentBlock, ToolStep } from "@/types/agent";

import { PILL } from "./SandwormRunBlock";

type ToolRunBlockProps = {
  block: Extract<AgentBlock, { type: "tool-run" }>;
  // The agent hasn't finished: its newest step turns until the next one lands
  isWorking?: boolean;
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

type StepRowProps = { step: ToolStep; isRunning: boolean };

function StepRow({ step: { kind, text, isError }, isRunning }: StepRowProps) {
  const { label, icon: Icon } = KIND[kind];

  if (isError) {
    return (
      <li
        data-item
        className="flex items-center gap-2 rounded-lg border border-red-500/30 px-2.5 py-1.5 text-[11.5px] text-red-700 dark:text-red-400"
      >
        <PiWarningCircle size={14} aria-hidden="true" className="flex-none" />
        <span className="[overflow-wrap:anywhere]">{text}</span>
      </li>
    );
  }
  return (
    <li
      data-item
      className="bg-hover-bg flex items-center gap-3 rounded-xl px-3 py-1.5 dark:bg-white/5"
    >
      <span className="bg-block-surface flex size-6 flex-none items-center justify-center rounded-lg border border-[#B1DDE8] dark:border-[#1A3A52]">
        {isRunning ? (
          <PiCircleNotch
            size={14}
            role="img"
            aria-label="Working"
            className="text-ink-400 animate-spin"
          />
        ) : (
          <Icon size={14} aria-hidden className="text-ink-200" />
        )}
      </span>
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
}: ToolRunBlockProps) {
  return (
    <section
      data-block
      aria-label="Your agent at work"
      className="bg-block-surface border-border-secondary dark:border-border-tertiary flex w-full flex-col gap-2 rounded-2xl rounded-bl-sm border px-3 py-2.5"
    >
      <header className="flex items-center gap-2 text-[12.5px] font-medium">
        <span
          aria-hidden="true"
          className="size-1.5 flex-none rounded-full bg-emerald-600"
        />
        Your agent
        {client && (
          <span className="text-ink-400 font-normal">through {client}</span>
        )}
      </header>
      <ol className="flex flex-col gap-1.5">
        {steps.map((step, index) => (
          <StepRow
            key={index}
            step={step}
            isRunning={Boolean(isWorking) && index === steps.length - 1}
          />
        ))}
      </ol>
    </section>
  );
}
