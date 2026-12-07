"use client";

import { useState } from "react";
import { PiCheck, PiCircleNotch, PiPushPin } from "react-icons/pi";

import { useResearchInStudio } from "@/components/Workspace/OpenResearchContext";
import { getErrorMessage } from "@/lib/strategies/client";

type AddToResearchProps = {
  note: string;
  onAdd: (note: string) => Promise<void>;
  // The agent has put it there itself
  isKept?: boolean;
};

type State = "idle" | "adding" | "added";

const LOOK: Record<State, { label: string; icon: typeof PiCheck }> = {
  idle: { label: "Add to research", icon: PiPushPin },
  adding: { label: "Adding…", icon: PiCircleNotch },
  added: { label: "Added to research", icon: PiCheck },
};

// Under an answer: keeps it, links and all, in the strategy's research notebook
export function AddToResearch({ note, onAdd, isKept }: AddToResearchProps) {
  const [pressed, setState] = useState<State>("idle");
  const state = isKept ? "added" : pressed;
  const [problem, setProblem] = useState<string>();
  const { label, icon: Icon } = LOOK[state];
  const research = useResearchInStudio();
  // Once it is in, the same button goes to where it went
  const canOpen = state === "added" && Boolean(research);

  const add = async () => {
    setState("adding");
    setProblem(undefined);
    try {
      await onAdd(note);
      setState("added");
    } catch (error) {
      setState("idle");
      setProblem(getErrorMessage(error));
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={canOpen ? research?.open : add}
        disabled={state !== "idle" && !canOpen}
        aria-label={label}
        title={canOpen ? "Open Studio / Research" : label}
        className="border-border-secondary dark:border-border-tertiary enabled:hover:bg-hover-bg mr-1 flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors max-lg:h-9"
      >
        <Icon
          aria-hidden="true"
          size={14}
          className={state === "adding" ? "animate-spin" : undefined}
        />
        {label}
      </button>
      {problem && (
        <p role="alert" className="text-error text-xs">
          {problem}
        </p>
      )}
    </>
  );
}
