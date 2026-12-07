"use client";

import { useEffect, useState } from "react";

import { HEADER, ROOM } from "@/constants/components/tour/product-tour";

import { type Rect, isSameRect } from "./layout";

// A thing that stays put as the page moves (a sticky bar, the header) is not chased by a scroll
function isFixedInPlace(element: HTMLElement) {
  for (let one: HTMLElement | null = element; one; one = one.parentElement) {
    const { position } = getComputedStyle(one);
    if (position === "fixed" || position === "sticky") return true;
  }
  return false;
}

// The same name can be in the header and on a phone's tab bar; the one that is on screen wins
function findShown(name: string) {
  return [
    ...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`),
  ].find(element => {
    const { width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0;
  });
}

// Puts the target just under the header so the card has room under it. One too tall to leave that room is shown from its
// top, and only moved when it isn't already in the upper part of the page.
function scrollToRoom(
  element: HTMLElement,
  { top, height }: DOMRect,
  smooth: boolean
) {
  const wanted = HEADER + 16;
  const isTall = height > window.innerHeight - HEADER - ROOM - 24;
  const isOff = isTall
    ? top < HEADER || top > window.innerHeight * 0.6
    : Math.abs(top - wanted) > 24;
  if (!isOff || isFixedInPlace(element)) return;
  window.scrollBy({ top: top - wanted, behavior: smooth ? "smooth" : "auto" });
}

// Where the thing a step points at is, read every frame while it is shown so a scroll, a resize or a page that settles
// late never leaves the spotlight behind. The page is scrolled to it only the first time it is found.
export function useTargetRect(name: string | undefined, smooth: boolean) {
  const [rect, setRect] = useState<Rect>();

  useEffect(() => {
    if (!name) return;
    let frame = 0;
    let hasScrolled = false;

    const read = () => {
      const element = findShown(name);
      const found = element?.getBoundingClientRect();
      if (element && found && !hasScrolled) {
        hasScrolled = true;
        scrollToRoom(element, found, smooth);
      }
      const next = found && {
        top: found.top,
        left: found.left,
        width: found.width,
        height: found.height,
      };
      setRect(previous => (isSameRect(previous, next) ? previous : next));
      frame = requestAnimationFrame(read);
    };

    read();
    return () => cancelAnimationFrame(frame);
  }, [name, smooth]);

  return name ? rect : undefined;
}
