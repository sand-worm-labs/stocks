import { useSyncExternalStore } from "react";

import {
  type AgentWindowState,
  initialWindow,
  readWindow,
} from "@/lib/agent/window";

const KEY = "agent-window";
const listeners = new Set<() => void>();
// Held here while it is being dragged, and written to the browser only when it is let go
let current: AgentWindowState | undefined;

function read() {
  if (current) return current;
  try {
    current = readWindow(localStorage.getItem(KEY));
  } catch {
    current = initialWindow;
  }
  return current;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function setAgentWindow(next: Partial<AgentWindowState>) {
  current = { ...read(), ...next };
  listeners.forEach(listener => listener());
}

export function keepAgentWindow() {
  try {
    localStorage.setItem(KEY, JSON.stringify(read()));
  } catch {}
}

// The same on every page, and after a reload
export const useAgentWindowState = () =>
  useSyncExternalStore(subscribe, read, () => initialWindow);
