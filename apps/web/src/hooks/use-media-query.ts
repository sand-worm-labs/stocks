"use client";

import { useCallback, useSyncExternalStore } from "react";

// Whether the window matches a media query, kept up to date as it is resized. False on the server and until the browser has been asked.
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query]
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
}
