"use client";

import { useEffect, useState } from "react";

import { loadThread } from "@/lib/agent/client";
import { isBeingResearched, notebooksByMessage } from "@/lib/notebook/links";
import type { AgentMessage } from "@/types/agent";

import { NotebookPanel } from "./NotebookPanel";

const LIVE_MS = 5000;
const QUIET_MS = 30_000;

type StrategyNotebookProps = { strategyId: string; isResearching?: boolean };

// The cells of the strategy's latest research notebook, in the page itself. Which notebook that is comes from the strategy's conversation,
// where whoever did the research (Sandworm's agent, the app's, or one from outside) left it.
export function StrategyNotebook({
  strategyId,
  isResearching = false,
}: StrategyNotebookProps) {
  const [messages, setMessages] = useState<AgentMessage[]>([]);

  useEffect(() => {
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

  const link = [...notebooksByMessage(messages).values()].flat().at(-1);
  if (!link) return null;

  return (
    <section aria-label="Research notebook">
      <NotebookPanel
        link={link}
        isLive={isResearching || isBeingResearched(messages, link)}
      />
    </section>
  );
}
