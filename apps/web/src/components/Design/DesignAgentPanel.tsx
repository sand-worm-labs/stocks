"use client";

import { useEffect, useRef } from "react";
import { PiArrowClockwise, PiWarningCircle } from "react-icons/pi";

import { AgentHeader } from "@/components/Agent/AgentHeader";
import { TextBlock } from "@/components/Agent/blocks/TextBlock";
import { ToolRunBlock } from "@/components/Agent/blocks/ToolRunBlock";
import { ComposerDock } from "@/components/Agent/ComposerDock";
import { RotatingGradientRing } from "@/components/Agent/RotatingGradientRing";
import { UserBubble } from "@/components/Agent/UserBubble";
import { BriefOrb } from "@/components/Brief/BriefOrb";
import { AgentComposer } from "@/components/Flow/AgentComposer";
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
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-[max(1rem,calc((100%-52rem)/2))] py-4"
        aria-live="polite"
      >
        <div className="flex justify-end pl-10">
          <UserBubble text={brief} />
        </div>

        <div className="flex flex-col gap-2">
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

          {/* The same words and steps the chat keeps, so nothing changes shape when the design is done */}
          {said && <TextBlock text={said} />}
          {actions.length > 0 && (
            <ToolRunBlock
              block={{ type: "tool-run", steps: actions }}
              isWorking={isWorking}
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
      <ComposerDock>
        <AgentComposer
          lockedHint={
            phase === "done"
              ? "Your rules are ready to read."
              : "You can chat here once your rules are written."
          }
          onStop={isWorking ? onStop : undefined}
        />
      </ComposerDock>
    </aside>
  );
}
