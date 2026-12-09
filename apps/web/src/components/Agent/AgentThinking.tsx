"use client";

import { useEffect, useState } from "react";

import { RotatingGradientRing } from "@/components/Agent/RotatingGradientRing";
import { pickNextVerb } from "@/constants/agent-verbs";

const VERB_INTERVAL_MS = 2200;

// The in-progress line: the ring Sandworm turns while its AI works, and a verb that changes. What the agent really does is told in the chat as its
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
      className="flex min-h-10 items-center gap-3"
    >
      <RotatingGradientRing size={22} />
      {/* The fade and the shimmer are each an animation, so each has an element of its own */}
      <span key={verb} aria-hidden="true" className="animate-fade-up min-w-0">
        <span className="text-shimmer text-[13px] font-medium">{verb}…</span>
      </span>
    </div>
  );
}
