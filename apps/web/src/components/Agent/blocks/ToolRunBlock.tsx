"use client";

import type { ComponentType } from "react";
import {
  PiCircleNotch,
  PiCoins,
  PiEye,
  PiPencilSimple,
  PiWarningCircle,
} from "react-icons/pi";

import { ReconnectSandwormButton } from "@/components/SandwormConnect/ReconnectSandwormButton";
import { useResearchInStudio } from "@/components/Workspace/OpenResearchContext";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AgentBlock, ErrorFix, ToolStep } from "@/types/agent";

import { PILL } from "./SandwormRunBlock";
import { Thoughts } from "./Thoughts";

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

function Refusal({ text, fix }: { text: string; fix?: ErrorFix }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-ink-400 flex items-start gap-2 text-[13px] leading-5">
        <PiWarningCircle
          size={15}
          aria-hidden="true"
          className="text-error mt-0.5 flex-none"
        />
        <span className="[overflow-wrap:anywhere]">{text}</span>
      </p>
      {fix === "connect-sandworm" && (
        <ReconnectSandwormButton className="ml-6" />
      )}
    </div>
  );
}

type StepRowProps = { step: ToolStep; isRunning: boolean };

function StepRow({
  step: { kind, text, isError, fix },
  isRunning,
}: StepRowProps) {
  const { label, icon: Icon } = KIND[kind];

  if (isError) {
    return (
      <li data-item className="px-3 py-1">
        <Refusal text={text} fix={fix} />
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
            size={15}
            role="img"
            aria-label="Working"
            className="flex-none animate-spin"
          />
        ) : (
          <Icon size={15} aria-hidden className="flex-none" />
        )}
      </span>
      <span className="min-w-0 flex-1 text-[12.5px] font-medium [overflow-wrap:anywhere]">
        {text}
      </span>
      <span className={PILL}>{label}</span>
    </li>
  );
}

const KEPT_PILL =
  "bg-mark-soft flex-none rounded-full px-2 py-0.5 text-[11px] font-medium";

// A way into the research where there is a Studio, and otherwise only the word that it was kept
function KeptInResearch() {
  const research = useResearchInStudio();
  if (!research) return <span className={KEPT_PILL}>Added to research</span>;

  return (
    <button
      type="button"
      onClick={research.open}
      title="Open Studio / Research"
      className={cn(KEPT_PILL, "hover:underline")}
    >
      Added to research
    </button>
  );
}

// What an agent from outside (Claude, through the Stocks MCP) did on this strategy in one turn, a step at a time and in plain words, drawn like
// Sandworm's own agent at work so the two read as one conversation.
export function ToolRunBlock({
  block: { client, steps },
  isWorking,
}: ToolRunBlockProps) {
  const refused = steps.filter(step => step.isError);
  // Said on the shut line: money moving is never something to go looking for
  const hasMovedMoney = steps.some(
    step => step.kind === "destructive" && !step.isError
  );
  const isKept = steps.some(
    step => step.tool === "add_to_research" && !step.isError
  );
  const latest = isWorking ? steps.at(-1)?.text : undefined;
  // What it last did, said while shut: a count of steps alone tells nothing. A refusal or money moved is said in its own place.
  const lastDone = isWorking
    ? undefined
    : steps.findLast(step => !step.isError && step.kind !== "destructive");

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
        {latest ?? formatCount(steps.length, "step")}
      </span>
      {isKept && <KeptInResearch />}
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
        whenShut={
          (lastDone || refused.length > 0) && (
            <>
              {lastDone && (
                <p className="text-ink-400 truncate text-[12.5px]">
                  {lastDone.text}
                </p>
              )}
              {refused.map((step, index) => (
                <Refusal key={index} text={step.text} fix={step.fix} />
              ))}
            </>
          )
        }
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
