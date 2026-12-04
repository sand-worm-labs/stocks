"use client";

import { useEffect, useState } from "react";

import { useConversationSources } from "@/hooks/use-conversation-sources";
import { loadThread } from "@/lib/agent/client";
import { findingsOf } from "@/lib/notebook/findings";
import type { AgentMessage } from "@/types/agent";

const LIVE_MS = 5000;
const QUIET_MS = 30_000;

// What research has left in the strategy's conversation, wherever it was done: the pages read or linked and the latest notebook, read again as it goes.
// Without a strategy of the person's own there is no conversation to read.
export function useResearchThread(strategyId?: string, isResearching = false) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);

  useEffect(() => {
    if (!strategyId) return;
    let isGone = false;
    const read = async () => {
      const thread = await loadThread(strategyId).catch(() => undefined);
      if (!isGone && thread) setMessages(thread.messages);
    };
    void read();
    const timer = setInterval(read, isResearching ? LIVE_MS : QUIET_MS);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [strategyId, isResearching]);

  const findings = findingsOf(messages);
  const research = useConversationSources(messages, isResearching);

  return { findings, ...research };
}
