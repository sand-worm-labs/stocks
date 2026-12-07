"use client";

import { useEffect, useRef } from "react";

import { useResearchInStudio } from "@/components/Workspace/OpenResearchContext";
import { countStepsByPanel } from "@/lib/agent/follow";
import type { AgentMessage } from "@/types/agent";

// Turns the Studio to what the agent has just worked on. What the conversation already held when it was read is left alone, so opening the
// page doesn't jump anywhere.
export function useFollowInStudio(messages: AgentMessage[], isReady: boolean) {
  const follow = useResearchInStudio()?.follow;
  const seen = useRef<ReturnType<typeof countStepsByPanel>>(undefined);

  useEffect(() => {
    if (!isReady) return;
    const before = seen.current;
    const now = countStepsByPanel(messages);
    seen.current = now;
    if (!before) return;

    if (now.research > before.research) return follow?.("research");
    if (now.rules > before.rules) follow?.("rules");
  }, [messages, isReady, follow]);
}
