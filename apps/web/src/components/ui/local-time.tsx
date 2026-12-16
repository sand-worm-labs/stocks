"use client";

import { useSyncExternalStore } from "react";

import { formatActivityTime, formatTime } from "@/lib/dates";

type LocalTimeProps = {
  at: string;
  // Given, it is said as the activity lists say it: "Today 12:13", "Yesterday", "12 Dec"
  now?: string;
  className?: string;
};

const neverChanges = () => () => {};

const UTC_CLOCK = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

/// A time in the person's own time zone. The server only knows UTC, so the page is drawn in UTC first, the same on the server and in the
/// browser, and the browser then switches it to its own clock: every screen shows the times the charts and alerts do.
export function LocalTime({ at, now, className }: LocalTimeProps) {
  const text = useSyncExternalStore(
    neverChanges,
    () => (now ? formatActivityTime(at, now) : formatTime(at)),
    // "Today" depends on the zone too, so a day label waits for the browser
    () => (now ? "" : UTC_CLOCK.format(new Date(at)))
  );
  return (
    <time dateTime={at} className={className}>
      {text}
    </time>
  );
}
