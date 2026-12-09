"use client";

import { Children, type ReactNode, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type StarterCarouselProps = {
  children: ReactNode;
  // Told which card is in the middle as the track is swiped, so a screen with one chosen follows what is shown
  onActive?: (index: number) => void;
};

// The starter cards: three side by side on a wide screen, and on a phone one at a time that is swiped through, with the next
// one peeking in from the side. The track runs to the screen's edges, which is why it takes the page's side padding back.
export function StarterCarousel({ children, onActive }: StarterCarouselProps) {
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const cards = Children.toArray(children);

  const readActive = () => {
    const element = track.current;
    if (!element) return;

    const middle = element.scrollLeft + element.clientWidth / 2;
    let nearest = 0;
    let nearestGap = Infinity;
    [...element.children].forEach((child, index) => {
      const { offsetLeft, offsetWidth } = child as HTMLElement;
      const gap = Math.abs(offsetLeft + offsetWidth / 2 - middle);
      if (gap >= nearestGap) return;
      nearestGap = gap;
      nearest = index;
    });
    if (nearest === active) return;
    setActive(nearest);
    onActive?.(nearest);
  };

  const show = (index: number) =>
    track.current?.children[index]?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });

  return (
    <div className="flex w-full flex-col gap-4">
      <ul
        ref={track}
        onScroll={readActive}
        className={cn(
          "relative -mx-4 flex w-[calc(100%+2rem)] snap-x snap-mandatory gap-4 overflow-x-auto px-[calc((100vw_-_min(76vw,24rem))/2)] pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "md:mx-0 md:grid md:w-full md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0"
        )}
      >
        {cards.map((card, index) => (
          <li
            key={index}
            className="w-[76vw] max-w-sm flex-none snap-center md:w-auto md:max-w-none"
          >
            {card}
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-1.5 md:hidden">
        {cards.map((_, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Show strategy ${index + 1} of ${cards.length}`}
            aria-current={index === active}
            onClick={() => show(index)}
            className={cn(
              "h-1.5 rounded-full transition-[width,background-color] duration-300",
              index === active
                ? "bg-ink-100 w-6"
                : "bg-border-secondary dark:bg-border-tertiary w-1.5"
            )}
          />
        ))}
      </div>
    </div>
  );
}
