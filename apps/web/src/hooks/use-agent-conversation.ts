"use client";

import { useCallback, useRef, useState } from "react";

import { replyTo } from "@/lib/agent/reply";
import type { AgentMessage } from "@/types/agent";

const REPLY_DELAY_MS = 1600;

export function useAgentConversation(initial: AgentMessage[]) {
  const [messages, setMessages] = useState(initial);
  const [thinking, setThinking] = useState(false);
  const count = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);

  const send = useCallback((text: string) => {
    const id = ++count.current;
    setMessages(current => [
      ...current,
      { id: `you-${id}`, from: "user", blocks: [{ type: "text", text }] },
    ]);
    setThinking(true);
    pending.current = setTimeout(() => {
      setThinking(false);
      setMessages(current => [...current, replyTo(text, `agent-${id}`)]);
    }, REPLY_DELAY_MS);
  }, []);

  const stop = useCallback(() => {
    clearTimeout(pending.current);
    setThinking(false);
  }, []);

  return { messages, thinking, send, stop };
}
