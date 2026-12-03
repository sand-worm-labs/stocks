"use client";

import { type RefObject, useEffect } from "react";

type TourKeys = {
  card: RefObject<HTMLDivElement | null>;
  index: number;
  isLast: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
};

// Tab stays on the card's buttons: from the last it goes to the first, and the other way round
function keepTabOnCard(event: KeyboardEvent, card: HTMLElement | null) {
  const buttons = [...(card?.querySelectorAll<HTMLElement>("button") ?? [])];
  const first = buttons[0];
  const end = buttons.at(-1);
  if (!first || !end) return;

  const isAtStart = event.shiftKey && document.activeElement === first;
  const isAtEnd = !event.shiftKey && document.activeElement === end;
  if (!isAtStart && !isAtEnd) return;

  event.preventDefault();
  (isAtStart ? end : first).focus();
}

export function useTourKeys({
  card,
  index,
  isLast,
  onBack,
  onNext,
  onSkip,
}: TourKeys) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") return onSkip();
      // Enter is the card's own only while the card has focus; on a button it presses that button
      if (event.key === "Enter" && document.activeElement === card.current)
        return onNext();
      if (event.key === "ArrowRight" && !isLast) return onNext();
      if (event.key === "ArrowLeft" && index > 0) return onBack();
      if (event.key === "Tab") keepTabOnCard(event, card.current);
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [card, index, isLast, onBack, onNext, onSkip]);
}
