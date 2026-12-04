import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

// A number kept in the browser, or none. The server and the first drawing show none, and the kept one follows.
export function useStoredNumber(key: string) {
  const read = () => {
    try {
      const stored = Number(localStorage.getItem(key));
      return stored > 0 ? stored : null;
    } catch {
      return null;
    }
  };
  const value = useSyncExternalStore(subscribe, read, () => null);

  const set = (next: number | null) => {
    try {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(Math.round(next)));
    } catch {}
    listeners.forEach(listener => listener());
  };
  return [value, set] as const;
}
