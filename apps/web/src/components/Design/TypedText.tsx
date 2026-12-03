"use client";

import { useEffect, useState } from "react";

const MS_PER_CHARACTER = 28;

/// Text that writes itself in, a letter at a time, from the first time it is given. New text starts over; with reduced motion it is all there
/// at once.
export function TypedText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const isReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (isReduced) return void setShown(text.length);

    setShown(0);
    const timer = setInterval(() => {
      setShown(count => {
        if (count >= text.length) clearInterval(timer);
        return Math.min(count + 1, text.length);
      });
    }, MS_PER_CHARACTER);
    return () => clearInterval(timer);
  }, [text]);

  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true">{text.slice(0, shown)}</span>
    </span>
  );
}
