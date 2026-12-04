"use client";

import { useState } from "react";
import { PiCheck, PiCircleNotch, PiNotePencil } from "react-icons/pi";

import { useResearchInStudio } from "@/components/Workspace/OpenResearchContext";
import { errorMessage } from "@/lib/strategies/client";

type AddToResearchProps = {
  note: string;
  onAdd: (note: string) => Promise<void>;
};

type State = "idle" | "adding" | "added";

const LOOK: Record<State, { label: string; icon: typeof PiCheck }> = {
  idle: { label: "Add to research", icon: PiNotePencil },
  adding: { label: "Adding…", icon: PiCircleNotch },
  added: { label: "Added to research", icon: PiCheck },
};

// Under an answer: keeps it, links and all, in the strategy's research notebook
export function AddToResearch({ note, onAdd }: AddToResearchProps) {
  const [state, setState] = useState<State>("idle");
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
      setProblem(errorMessage(error));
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
        className="text-ink-400 enabled:hover:text-ink-100 enabled:hover:bg-hover-bg flex h-6 min-w-6 items-center justify-center gap-1 rounded-md px-1 text-[11px] font-medium transition-colors max-lg:h-9 max-lg:min-w-9"
      >
        <Icon
          aria-hidden="true"
          size={13}
          className={state === "adding" ? "animate-spin" : undefined}
        />
        {/* An icon until it is in, so it doesn't compete with the answer above it */}
        {state === "added" && label}
      </button>
      {problem && (
        <p role="alert" className="text-error text-xs">
          {problem}
        </p>
      )}
    </>
  );
}
