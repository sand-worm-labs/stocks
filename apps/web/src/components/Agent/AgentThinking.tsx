"use client";

import { useEffect, useState } from "react";

import { BriefOrb } from "@/components/Brief/BriefOrb";

// Past this, a person wonders whether it has stopped
const LONG_WAIT_MS = 15_000;

// Only what is known while an answer is awaited: that it is being worked on. What the agent really does is told in the chat as
// its own steps, so nothing is guessed at here.
export function AgentThinking() {
  const [isLong, setLong] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-8 items-center gap-3"
    >
      <BriefOrb className="block size-8 flex-none" />
      <span
        key={String(isLong)}
        className="animate-fade-up text-ink-400 min-w-0 text-[13px] font-medium"
      >
        {isLong ? "Still working on it. This can take a while…" : "Thinking…"}
      </span>
    </div>
  );
}
