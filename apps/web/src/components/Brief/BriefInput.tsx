"use client";

import { useEffect } from "react";
import { PiCircleNotch, PiPaperPlaneTilt } from "react-icons/pi";

import { AgentModelSelect } from "@/components/Agent/AgentModelSelect";
import { buttonVariants } from "@/components/Button/Button";
import { PromptBox } from "@/components/PromptBox/PromptBox";
import { BRIEF_PROMPTS } from "@/constants/flow";
import { dropPendingBrief, readPendingBrief } from "@/lib/brief/pending";
import { cn } from "@/lib/utils";

import { useStartStrategy } from "./useStartStrategy";

const SEND_CLASSNAME = buttonVariants({
  intent: "create",
  size: "compact",
  className: "min-h-0 rounded-full p-2.5",
});

type BriefInputProps = {
  value: string;
  onChange: (value: string) => void;
  canContinue: boolean;
  actionLabel: string;
  isSignedIn: boolean;
};

export function BriefInput({
  value,
  onChange,
  canContinue,
  actionLabel,
  isSignedIn,
}: BriefInputProps) {
  const { start, busy } = useStartStrategy();

  // What they sent before signing in goes back in the box, and is sent once they are in
  useEffect(() => {
    const pending = readPendingBrief();
    if (!pending) return;
    onChange(pending);
    if (!isSignedIn) return;
    dropPendingBrief();
    void start(pending);
  }, [isSignedIn, onChange, start]);

  // `data-starting` is what turns the ring round the robot above (AgentRobot), from the send until the page changes
  return (
    <div data-tour="idea-box" data-starting={busy}>
      <PromptBox
        id="brief"
        label="Your idea"
        value={value}
        onChange={onChange}
        onSubmit={() => canContinue && start(value)}
        prompts={BRIEF_PROMPTS}
        controls={
          <>
            {/* The models are the account's, so there is nothing to pick before signing in */}
            {isSignedIn && <AgentModelSelect />}
            <button
              type="button"
              disabled={!canContinue || busy}
              aria-label={actionLabel}
              aria-busy={busy}
              onClick={() => start(value)}
              className={cn(
                SEND_CLASSNAME,
                (!canContinue || busy) && "cursor-not-allowed",
                !canContinue &&
                  "bg-disabled dark:bg-disabled border-transparent dark:text-white"
              )}
            >
              {busy ? (
                <PiCircleNotch size={18} className="animate-spin" />
              ) : (
                <PiPaperPlaneTilt size={18} />
              )}
            </button>
          </>
        }
      />
    </div>
  );
}
