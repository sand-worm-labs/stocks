"use client";

import { useEffect, useState } from "react";

import { computeKeyboardArea, type KeyboardArea } from "@/lib/agent/keyboard";

// The part of the screen the on-screen keyboard leaves free, while one is up. A fixed element is placed against the whole page,
// which on a phone runs on behind the keyboard, so it has to be told.
export function useKeyboardArea() {
  const [area, setArea] = useState<KeyboardArea>();

  useEffect(() => {
    const visible = window.visualViewport;
    if (!visible) return;
    const read = () =>
      setArea(computeKeyboardArea(window.innerHeight, visible));
    visible.addEventListener("resize", read);
    visible.addEventListener("scroll", read);
    return () => {
      visible.removeEventListener("resize", read);
      visible.removeEventListener("scroll", read);
    };
  }, []);

  return area;
}
