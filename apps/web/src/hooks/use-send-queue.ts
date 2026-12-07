"use client";

import { useCallback, useRef, useState } from "react";

import { asOneMessage, countThatFit } from "@/lib/agent/queue";

export type QueuedMessage = { id: string; text: string };

type Deliver = (text: string) => Promise<void>;

type Job = QueuedMessage & { deliver: Deliver };

// The API answers one message at a time for a strategy, so what is sent meanwhile waits here, and then goes as one message
// with one answer
export function useSendQueue() {
  const [queued, setQueued] = useState<QueuedMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  // Held in refs too, as the loop that sends them outlives the render it started in
  const jobs = useRef<Job[]>([]);
  const isLooping = useRef(false);
  const count = useRef(0);

  const show = useCallback(() => {
    setQueued(jobs.current.map(({ id, text }) => ({ id, text })));
  }, []);

  const sendInTurn = useCallback(async () => {
    isLooping.current = true;
    setIsSending(true);
    while (jobs.current.length) {
      const waiting = jobs.current.map(({ text }) => text);
      const turn = jobs.current.splice(0, countThatFit(waiting));
      show();
      const together = asOneMessage(turn.map(({ text }) => text));
      // Sent as the last one would be, which has the person's latest choice of model
      await turn.at(-1)?.deliver(together);
    }
    isLooping.current = false;
    setIsSending(false);
  }, [show]);

  // `deliver` says its own failures and never throws, so one that fails doesn't hold up the rest
  const add = useCallback(
    (text: string, deliver: Deliver) => {
      const id = String(++count.current);
      jobs.current.push({ id, text, deliver });
      if (!isLooping.current) return sendInTurn();
      show();
      return Promise.resolve();
    },
    [sendInTurn, show]
  );

  const remove = useCallback(
    (id: string) => {
      jobs.current = jobs.current.filter(job => job.id !== id);
      show();
    },
    [show]
  );

  const clear = useCallback(() => {
    jobs.current = [];
    show();
  }, [show]);

  return { queued, isSending, add, remove, clear };
}
