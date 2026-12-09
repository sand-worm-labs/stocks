"use client";

import { useCallback, useSyncExternalStore } from "react";

// Some browsers built into other apps, and the test runner, have no media queries
const canQuery = () => typeof window.matchMedia === "function";

// Whether the window matches a media query, kept up to date as it is resized. False on the server and until the browser has been asked.
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!canQuery()) return () => {};
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query]
  );

  return useSyncExternalStore(
    subscribe,
    () => canQuery() && window.matchMedia(query).matches,
    () => false
  );
}
