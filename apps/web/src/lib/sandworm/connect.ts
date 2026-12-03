"use client";

// The API says "Connect Sandworm again" (a 401) when it has no login of the person's on Sandworm that works. The way back is Sandworm's own
// page, where they say yes, and then they land on the page they left.
export const needsConnect = (status: number, message: string) =>
  status === 401 && /connect sandworm/i.test(message);

export function connectSandworm() {
  const here = `${window.location.pathname}${window.location.search}`;
  window.location.assign(
    `/api/auth/sandworm/connect?returnTo=${encodeURIComponent(here)}`
  );
}
