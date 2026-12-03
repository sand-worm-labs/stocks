"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const FLASH_MS = 1200;

type Change = { direction: "up" | "down"; count: number };

/// Its children, with a green or red glow that fades when the value goes up or down. The glow is a layer of its own whose opacity fades,
/// so the browser only blends it: fading the background colour instead repaints whatever it sits in, which in the moving price ticker is
/// the whole strip, and Firefox stutters doing that.
export function Flash({
  value,
  children,
}: {
  value?: number;
  children: ReactNode;
}) {
  const previous = useRef(value);
  const [change, setChange] = useState<Change>();

  useEffect(() => {
    if (
      value === undefined ||
      previous.current === undefined ||
      value === previous.current
    ) {
      previous.current = value;
      return;
    }

    const direction = value > previous.current ? "up" : "down";
    previous.current = value;
    // Counted, so a second move the same way glows again instead of carrying on the first glow
    setChange(last => ({ direction, count: (last?.count ?? 0) + 1 }));
    const timer = setTimeout(() => setChange(undefined), FLASH_MS);
    return () => clearTimeout(timer);
  }, [value]);

  return (
    <span className="relative -mx-1.5 inline-block rounded-md px-1.5 py-0.5">
      {change && (
        <span
          key={change.count}
          aria-hidden="true"
          className={cn(
            "animate-flash pointer-events-none absolute inset-0 rounded-md",
            change.direction === "up" ? "bg-emerald-500/35" : "bg-red-500/35"
          )}
        />
      )}
      <span className="relative">{children}</span>
    </span>
  );
}
