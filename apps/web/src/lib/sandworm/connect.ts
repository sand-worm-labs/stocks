"use client";

import { toast } from "sonner";

import {
  NEEDS_CONNECT_NOTICE,
  RECONNECT_LABEL,
} from "@/constants/sandworm-connect";

// The API says "Connect Sandworm again" (a 401) when it has no login of the person's on Sandworm that works. The way back is Sandworm's own
// page, where they say yes, and then they land on the page they left.
export const needsConnect = (status: number, message: string) =>
  status === 401 && /connect sandworm/i.test(message);

const FAILED_AT_KEY = "sandworm-connect-failed-at";
// After a connection fails, nothing sends them back to Sandworm on its own for this long: they choose to try again
const HOLD_AFTER_FAILURE_MS = 5 * 60_000;
const NEEDS_CONNECT_TOAST = "sandworm-needs-connect";

export function rememberConnectFailed() {
  sessionStorage.setItem(FAILED_AT_KEY, String(Date.now()));
}

export function forgetConnectFailed() {
  sessionStorage.removeItem(FAILED_AT_KEY);
}

const hasJustFailed = () => {
  const failedAt = Number(sessionStorage.getItem(FAILED_AT_KEY));
  return Date.now() - failedAt < HOLD_AFTER_FAILURE_MS;
};

/// Sends them to Sandworm to connect it, from a button they pressed
export function connectSandworm() {
  const here = `${window.location.pathname}${window.location.search}`;
  window.location.assign(
    `/api/auth/sandworm/connect?returnTo=${encodeURIComponent(here)}`
  );
}

/// The same, when a call found the login gone. Straight after a failed try it asks instead, or a failure that repeats would send them
/// round and round Sandworm's page.
export function askToConnectSandworm() {
  if (!hasJustFailed()) return connectSandworm();
  toast.message(NEEDS_CONNECT_NOTICE.title, {
    id: NEEDS_CONNECT_TOAST,
    description: NEEDS_CONNECT_NOTICE.description,
    action: { label: RECONNECT_LABEL, onClick: connectSandworm },
  });
}
