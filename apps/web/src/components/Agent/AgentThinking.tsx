"use client";

import { useEffect, useState } from "react";

import { pickNextVerb } from "@/constants/agent-verbs";

import { RotatingGradientRing } from "./RotatingGradientRing";

const VERB_INTERVAL_MS = 2200;

// Sandworm's in-progress line: the turning ring and a verb that changes. What the agent really does is told in the chat as its
// own steps.
export function AgentThinking() {
  const [verb, setVerb] = useState(() => pickNextVerb(""));

  useEffect(() => {
    const timer = setInterval(
      () => setVerb(current => pickNextVerb(current)),
      VERB_INTERVAL_MS
    );
    return () => clearInterval(timer);
  }, []);

  // A screen reader is told once that it is working, not each new verb
  return (
    <div
      role="status"
      aria-label="Thinking"
      className="flex min-h-8 items-center gap-2"
    >
      <RotatingGradientRing />
      <span
        key={verb}
        aria-hidden="true"
        className="animate-fade-up text-ink-400 min-w-0 text-[13px]"
      >
        {verb}…
      </span>
    </div>
  );
}
