"use client";

import { useEffect, useState } from "react";

import { useConversationSources } from "@/hooks/use-conversation-sources";
import { watchThread } from "@/lib/agent/watch-thread";
import { listFindings } from "@/lib/notebook/findings";
import type { AgentMessage } from "@/types/agent";

// What research has left in the strategy's conversation, wherever it was done: the pages read or linked and the latest notebook, read again as it goes.
// Without a strategy of the person's own there is no conversation to read.
export function useResearchThread(strategyId?: string, isResearching = false) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [otherNotebooks, setOtherNotebooks] = useState<string[]>([]);

  useEffect(() => {
    if (!strategyId) return;
    return watchThread(strategyId, (kept, others) => {
      setMessages(kept);
      setOtherNotebooks(others);
    });
  }, [strategyId]);

  const findings = listFindings(messages);
  const research = useConversationSources(
    messages,
    isResearching,
    otherNotebooks
  );

  return { findings, ...research };
}
