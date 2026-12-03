"use client";

import { useEffect, useState } from "react";

import { BriefOrb } from "@/components/Brief/BriefOrb";

const AGENT_VERBS = [
  "Reading your rules",
  "Pulling live prices",
  "Checking liquidity on Base",
  "Weighing the stocks",
  "Comparing with the S&P 500",
  "Testing the worst drop",
  "Checking the caps",
];

const AGENT_VERB_INTERVAL_MS = 2200;

export function AgentThinking() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setIndex(current => (current + 1) % AGENT_VERBS.length),
      AGENT_VERB_INTERVAL_MS
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-8 items-center gap-3"
    >
      <BriefOrb className="block size-8 flex-none" />
      <span className="text-ink-400 min-w-0 truncate text-[13px] font-medium">
        <span key={index} className="animate-fade-up inline-block">
          {AGENT_VERBS[index]}…
        </span>
      </span>
    </div>
  );
}
