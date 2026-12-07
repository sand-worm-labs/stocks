"use client";

import { useEffect, useRef } from "react";
import { PiArrowClockwise, PiWarningCircle } from "react-icons/pi";

import { AgentHeader } from "@/components/Agent/AgentHeader";
import { ToolRunBlock } from "@/components/Agent/blocks/ToolRunBlock";
import { RotatingGradientRing } from "@/components/Agent/RotatingGradientRing";
import { StopButton } from "@/components/Agent/StopButton";
import { BriefOrb } from "@/components/Brief/BriefOrb";
import type { DesignState } from "@/types/design";

type DesignAgentPanelProps = {
  brief: string;
  design: DesignState;
  onRetry: () => void;
  onStop: () => void;
};

// What the agent is doing, said beside the orb, for each part of the design
function describeStatus({
  phase,
  said,
  name,
  findings,
  focus,
  rules,
}: DesignState) {
  if (phase === "done") return "Done. Opening your rules…";
  if (phase === "failed") return "I couldn't finish designing it";
  if (!said && !name) return "Reading your idea…";
  if (findings.length && !focus) return "Researching your idea…";
  return rules.length ? "Writing your rules…" : "Designing your strategy…";
}

/// The agent beside a strategy being designed, at work: the person's idea, what the agent says as it goes, and each part it has made, as it
/// makes it. It slides in as the page opens, and the conversation carries on here once the rules are written.
export function DesignAgentPanel({
  brief,
  design,
  onRetry,
  onStop,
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
      className="animate-panel flex h-full min-h-0 flex-col"
    >
      <AgentHeader />
      <div
        ref={stream}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        <div className="flex justify-end pl-10">
          <p className="bg-hover-bg w-fit max-w-full rounded-3xl px-4 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap dark:bg-white/5">
            {brief}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div role="status" className="flex min-h-8 items-center gap-3">
            {isWorking ? (
              <RotatingGradientRing />
            ) : (
              <BriefOrb className="block size-8 flex-none opacity-60" />
            )}
            <span
              key={describeStatus(design)}
              className="animate-fade-up text-ink-400 text-[13px] font-medium"
            >
              {describeStatus(design)}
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
            <ToolRunBlock
              block={{ type: "tool-run", steps: actions }}
              isWorking={isWorking}
              isStartingOpen
            />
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
      <div className="border-border-secondary text-ink-400 dark:border-border-tertiary flex items-center justify-between gap-3 border-t px-4 py-3 text-xs">
        <p>
          {isWorking
            ? "You can chat here once your rules are written."
            : "Your rules are ready to read."}
        </p>
        {isWorking && <StopButton onStop={onStop} />}
      </div>
    </aside>
  );
}
