"use client";

import { type ComponentType, useState } from "react";
import {
  PiBrain,
  PiChartBar,
  PiCircleNotch,
  PiCode,
  PiOctagon,
  PiTextT,
  PiWarningCircle,
} from "react-icons/pi";
import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";

import { formatCount } from "@/lib/format";
import type { AgentBlock, RunPart, RunStatus } from "@/types/agent";

import { Thoughts } from "./Thoughts";

type SandwormRunBlockProps = {
  block: Extract<AgentBlock, { type: "sandworm-run" }>;
};
type Icon = ComponentType<{
  size?: number;
  className?: string;
  "aria-hidden"?: boolean;
}>;
type Part<Type extends RunPart["type"]> = Extract<RunPart, { type: Type }>;
type Step = Part<"thinking" | "action" | "asked">;

// The kinds of cell the agent writes, with the icon and the word the main Sandworm app's chat gives them
const CELL: Record<string, { label: string; icon: Icon }> = {
  python: { label: "Python", icon: PiCode },
  markdown: { label: "Markdown", icon: PiTextT },
  visualization: { label: "Chart", icon: PiChartBar },
  visualization_v2: { label: "Chart", icon: PiChartBar },
};

const STATUS_TEXT: Record<RunStatus, string> = {
  running: "Working in your notebook",
  done: "Finished",
  failed: "Stopped",
};

const ACTION_WORD = { making: "Writing", made: "Created", ran: "Ran" } as const;

export const PILL =
  "text-ink-400 bg-block-surface flex-none rounded-full px-2 py-0.5 text-[10px] font-medium";

const isStep = (part: RunPart): part is Step =>
  part.type === "thinking" || part.type === "action" || part.type === "asked";
const isSaid = (part: RunPart): part is Part<"text"> => part.type === "text";
const isFailure = (part: RunPart): part is Part<"error"> =>
  part.type === "error";

// What the shut line says it is doing: the cell it is on, while it is on one
function describeStatus(status: RunStatus, parts: RunPart[]) {
  const last = parts.at(-1);
  if (status !== "running" || last?.type !== "action")
    return STATUS_TEXT[status];

  return `${ACTION_WORD[last.state]} “${last.title}”…`;
}

function Dots() {
  return (
    <span
      aria-hidden="true"
      className="ml-1 inline-flex items-center gap-[3px]"
    >
      {[0, 1, 2].map(i => (
        <span
          key={i}
          style={{ animationDelay: `${i * 0.22}s` }}
          className="bg-mark block size-[3px] animate-pulse rounded-full"
        />
      ))}
    </span>
  );
}

// A cell the agent is writing or has run, with its kind and whether it is done
function ActionRow({ part }: { part: Part<"action"> }) {
  const cell = CELL[part.blockType?.toLowerCase() ?? ""];
  const Icon = cell?.icon ?? PiOctagon;
  const isMaking = part.state === "making";

  return (
    <li
      data-item
      className="bg-hover-bg flex items-center gap-2.5 rounded-2xl px-3 py-2 dark:bg-white/5"
    >
      {isMaking ? (
        <PiCircleNotch
          size={15}
          aria-hidden
          className="text-mark flex-none animate-spin"
        />
      ) : (
        <Icon size={15} aria-hidden className="text-mark flex-none" />
      )}
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-[12.5px] font-medium">
        <span className="text-ink-400 flex-none">
          {ACTION_WORD[part.state]}
        </span>
        <span className="truncate">{part.title}</span>
      </span>
      <span className={PILL}>{cell?.label ?? part.blockType ?? "Cell"}</span>
    </li>
  );
}

// What it is thinking, short and tucked away until opened, as in Sandworm's chat
function ThinkingRow({ text, isActive }: { text: string; isActive: boolean }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <li
      data-item
      className="text-ink-400 flex flex-col gap-1 px-3 text-[12.5px]"
    >
      <button
        type="button"
        onClick={() => setOpen(open => !open)}
        aria-expanded={isOpen}
        className="hover:text-ink-100 flex w-fit items-center gap-2 transition-colors"
      >
        <PiBrain size={15} aria-hidden="true" />
        {isActive ? "Thinking" : "Thought"}
        {isActive && <Dots />}
      </button>
      {isOpen && (
        <p className="border-border-secondary dark:border-border-tertiary border-l-2 pl-3 leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap">
          {text}
        </p>
      )}
    </li>
  );
}

function StepRow({ part, isActive }: { part: Step; isActive: boolean }) {
  switch (part.type) {
    case "thinking":
      return <ThinkingRow text={part.text} isActive={isActive} />;
    case "action":
      return <ActionRow part={part} />;
    case "asked":
      return (
        <li
          data-item
          className="text-ink-400 px-3 text-xs leading-5 [overflow-wrap:anywhere]"
        >
          <span className="font-medium">
            Stocks asked it to put that right:
          </span>{" "}
          {part.text}
        </li>
      );
  }
}

// Sandworm's agent at work, shown in the strategy's own chat so the person can follow it from here. Its steps fold into one line; what it
// says and what went wrong are read straight off. The work itself is in the notebook, which is one click away.
export function SandwormRunBlock({
  block: { status, notebookUrl, runner, parts },
}: SandwormRunBlockProps) {
  const isRunning = status === "running";
  const who = runner === "agent" ? "Your agent" : "Sandworm's agent";
  const steps = parts.filter(isStep);
  const said = parts.filter(isSaid);
  const failures = parts.filter(isFailure);
  const lastPart = parts.at(-1);

  const progress = (
    <>
      <span role="status" className="text-ink-400 min-w-0 truncate">
        {describeStatus(status, parts)}
        {isRunning && <Dots />}
      </span>
      {notebookUrl && (
        <PublicNotebookLink
          url={notebookUrl}
          className="text-ink-400 hover:text-ink-100 ml-auto text-xs whitespace-nowrap transition-colors"
        >
          Open notebook ↗
        </PublicNotebookLink>
      )}
    </>
  );

  return (
    <section
      data-block
      aria-label={`${who} at work`}
      className="flex w-full flex-col gap-3"
    >
      <Thoughts title={who} aside={progress}>
        {steps.length === 0 ? (
          <p className="text-ink-400 text-[12.5px]">Nothing to show yet</p>
        ) : (
          <>
            <p className="sr-only">{formatCount(steps.length, "step")}</p>
            <ol className="flex flex-col gap-1.5">
              {steps.map((part, index) => (
                <StepRow
                  key={index}
                  part={part}
                  isActive={isRunning && part === lastPart}
                />
              ))}
            </ol>
          </>
        )}
      </Thoughts>

      {parts.length === 0 && (
        <p className="text-ink-400 text-[13px]">Getting started</p>
      )}
      {said.map((part, index) => (
        <p
          key={index}
          className="text-sm leading-7 [overflow-wrap:anywhere] whitespace-pre-wrap"
        >
          {part.text}
        </p>
      ))}
      {failures.map((part, index) => (
        <p
          key={index}
          className="text-ink-400 flex items-start gap-2 text-[13px] leading-5"
        >
          <PiWarningCircle
            size={15}
            aria-hidden="true"
            className="text-error mt-0.5 flex-none"
          />
          <span
            title={part.message}
            className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]"
          >
            {part.message}
          </span>
        </p>
      ))}
    </section>
  );
}
