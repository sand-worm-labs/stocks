"use client";

import { useState } from "react";
import { PiCheck, PiCircleNotch, PiNotePencil } from "react-icons/pi";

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
        onClick={add}
        disabled={state !== "idle"}
        className="border-border-secondary dark:border-border-tertiary enabled:hover:bg-hover-bg ml-2 flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-60 max-lg:h-9"
      >
        <Icon
          aria-hidden="true"
          size={15}
          className={state === "adding" ? "animate-spin" : undefined}
        />
        {label}
      </button>
      {problem && (
        <p role="alert" className="text-error ml-2 text-xs">
          {problem}
        </p>
      )}
    </>
  );
}
