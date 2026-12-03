"use client";

import { useEffect, useRef } from "react";
import { PiArrowClockwise, PiCheck, PiWarningCircle } from "react-icons/pi";

import { AgentHeader } from "@/components/Agent/AgentHeader";
import { BriefOrb } from "@/components/Brief/BriefOrb";
import type { DesignState } from "@/types/design";

type DesignAgentPanelProps = {
  brief: string;
  design: DesignState;
  onRetry: () => void;
};

// What the agent is doing, said beside the orb, for each part of the design
function statusOf({ phase, said, name, rules }: DesignState) {
  if (phase === "done") return "Done. Opening your rules…";
  if (phase === "failed") return "I couldn't finish designing it";
  if (!said && !name) return "Reading your idea…";
  return rules.length ? "Writing your rules…" : "Designing your strategy…";
}

/// The agent beside a strategy being designed, at work: the person's idea, what the agent says as it goes, and each part it has made, as it
/// makes it. It slides in as the page opens, and the conversation carries on here once the rules are written.
export function DesignAgentPanel({
  brief,
  design,
  onRetry,
}: DesignAgentPanelProps) {
  const stream = useRef<HTMLDivElement>(null);
  const { phase, said, actions, error } = design;
  const isWorking = phase === "starting" || phase === "designing";

  // What the agent adds stays in view as it writes
  useEffect(() => {
    stream.current?.scrollTo({
      top: stream.current.scrollHeight,
      behavior: "smooth",
    });
  }, [said, actions.length, phase]);

  return (
    <aside
      aria-label="Agent"
      className="animate-panel border-border-secondary bg-block-surface dark:border-border-tertiary flex h-full flex-col border-t lg:border-t-0 lg:border-l"
    >
      <AgentHeader />
      <div
        ref={stream}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        <div className="flex justify-end pl-10">
          <p className="bg-hover-bg border-hover-border dark:border-border-tertiary w-fit max-w-full rounded-2xl rounded-br-sm border px-4 py-2.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap dark:bg-white/5">
            {brief}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div role="status" className="flex min-h-8 items-center gap-3">
            <BriefOrb
              className={
                isWorking
                  ? "block size-8 flex-none"
                  : "block size-8 flex-none opacity-60"
              }
            />
            <span
              key={statusOf(design)}
              className="animate-fade-up text-ink-400 text-[13px] font-medium"
            >
              {statusOf(design)}
            </span>
          </div>

          {said && (
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap">
              {said}
              {isWorking && (
                <span
                  aria-hidden="true"
                  className="bg-ink-300 ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle"
                />
              )}
            </p>
          )}

          {actions.length > 0 && (
            <ol aria-label="What it has done" className="flex flex-col gap-1.5">
              {actions.map(({ id, text }) => (
                <li
                  key={id}
                  className="animate-fade-up text-ink-300 flex items-start gap-2 text-[13px]"
                >
                  <PiCheck
                    aria-hidden="true"
                    className="mt-0.5 flex-none text-emerald-600 dark:text-emerald-400"
                  />
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          )}

          {phase === "failed" && (
            <div className="animate-fade-up flex flex-col items-start gap-2">
              <p className="text-error flex items-center gap-2 text-[13px]">
                <PiWarningCircle aria-hidden="true" className="flex-none" />
                {error}
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="border-border hover:bg-hover-bg dark:border-border-tertiary flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
              >
                <PiArrowClockwise aria-hidden="true" />
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="border-border-secondary text-ink-400 dark:border-border-tertiary border-t px-4 py-3 text-xs">
        {isWorking
          ? "You can chat here once your rules are written."
          : "Your rules are ready to read."}
      </p>
    </aside>
  );
}
