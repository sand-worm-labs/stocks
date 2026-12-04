"use client";

import { useEffect, useState } from "react";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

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
  const isReduced = usePrefersReducedMotion();
  // How far each text has been typed is kept with the text, so a new one starts from nothing without being reset
  const [typed, setTyped] = useState({ text, count: 0 });

  useEffect(() => {
    if (isReduced) return;
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      setTyped({ text, count });
      if (count >= text.length) clearInterval(timer);
    }, MS_PER_CHARACTER);
    return () => clearInterval(timer);
  }, [text, isReduced]);

  const typedSoFar = typed.text === text ? typed.count : 0;
  const shown = isReduced ? text.length : typedSoFar;

  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true">{text.slice(0, shown)}</span>
    </span>
  );
}
