import type { AgentMessage } from "@/types/agent";

import { loadThread } from "./client";

// An agent outside the app writes to the conversation without the page knowing, so it is looked at this often
const EVERY_MS = 5000;
// Sent on the window when something on the page has added to a conversation, so it is read at once
const CHANGED_EVENT = "stocks:thread-changed";

export const notifyThreadChanged = () =>
  window.dispatchEvent(new Event(CHANGED_EVENT));

type Listener = (
  messages: AgentMessage[],
  otherNotebooks: string[],
  isWorking: boolean
) => void;

type Watch = {
  listeners: Set<Listener>;
  messages?: AgentMessage[];
  otherNotebooks?: string[];
  isWorking?: boolean;
  // What was last handed out, as words, so the same conversation is not handed out again
  seen?: string;
  // Reads are numbered, so a slow one that lands after a newer one is dropped
  asked: number;
  taken: number;
  stop: () => void;
};

// One for each strategy, however many parts of the page are following it
const watches = new Map<string, Watch>();

async function read(strategyId: string, watch: Watch) {
  if (document.visibilityState !== "visible") return;
  const turn = ++watch.asked;
  const thread = await loadThread(strategyId).catch(() => undefined);
  if (!thread || turn < watch.taken) return;
  watch.taken = turn;

  const { messages, otherNotebooks = [], isWorking = false } = thread;
  const seen = JSON.stringify([messages, otherNotebooks, isWorking]);
  if (seen === watch.seen) return;
  watch.seen = seen;
  watch.messages = messages;
  watch.otherNotebooks = otherNotebooks;
  watch.isWorking = isWorking;
  watch.listeners.forEach(listener =>
    listener(messages, otherNotebooks, isWorking)
  );
}

function start(strategyId: string) {
  const watch: Watch = {
    listeners: new Set(),
    asked: 0,
    taken: 0,
    stop: () => {},
  };
  const look = () => void read(strategyId, watch);
  const timer = setInterval(look, EVERY_MS);
  window.addEventListener(CHANGED_EVENT, look);
  document.addEventListener("visibilitychange", look);
  watch.stop = () => {
    clearInterval(timer);
    window.removeEventListener(CHANGED_EVENT, look);
    document.removeEventListener("visibilitychange", look);
  };
  watches.set(strategyId, watch);
  return watch;
}

/// Follows a strategy's conversation: told what it holds, and again each time that changes. Returns how to stop following.
export function watchThread(strategyId: string, listener: Listener) {
  const known = watches.get(strategyId);
  const watch = known ?? start(strategyId);
  watch.listeners.add(listener);
  if (!known) void read(strategyId, watch);
  if (watch.messages)
    listener(
      watch.messages,
      watch.otherNotebooks ?? [],
      watch.isWorking ?? false
    );

  return () => {
    watch.listeners.delete(listener);
    if (watch.listeners.size) return;
    watch.stop();
    watches.delete(strategyId);
  };
}
