import { type RefObject, useEffect } from "react";

import { isTextBox } from "@/lib/robot/is-text-box";
import {
  AT_REST,
  isStill,
  pressKey,
  type Spin,
  turnFor,
} from "@/lib/robot/spin";

// A frame that took longer than this, such as one after the tab was hidden, is counted as this long, so nothing leaps
const LONGEST_FRAME_MS = 50;

// Turns an element as someone types, faster the faster they type. Frames are asked for only while it is turning.
export function useTypingSpin(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const ring = ref.current;
    const wantsStillness = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;
    if (!ring || wantsStillness) return;

    let spin: Spin = AT_REST;
    let frame: number | undefined;
    let last = 0;

    const turn = (now: number) => {
      spin = turnFor(spin, Math.min(now - last, LONGEST_FRAME_MS));
      last = now;
      ring.style.transform = `rotate(${spin.angle.toFixed(1)}deg)`;
      frame = isStill(spin) ? undefined : requestAnimationFrame(turn);
    };

    const push = ({ target }: Event) => {
      if (!isTextBox(target)) return;
      spin = pressKey(spin);
      if (frame !== undefined) return;
      last = performance.now();
      frame = requestAnimationFrame(turn);
    };

    document.addEventListener("input", push);
    return () => {
      document.removeEventListener("input", push);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [ref]);
}
