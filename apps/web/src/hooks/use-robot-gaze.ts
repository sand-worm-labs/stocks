import { type RefObject, useEffect } from "react";

// How far the pointer is from the robot, in pixels, for it to be looking all the way that way
const FULL_LOOK_PX = 260;
// About how many characters a line of the idea box holds: the eyes cross with the words being typed
const LINE_CHARACTERS = 70;
// How long after a key it still counts as typing
const TYPING_MS = 350;

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

const isTextBox = (
  target: EventTarget | null
): target is HTMLTextAreaElement | HTMLInputElement =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && target.type === "text");

// Turns the robot's eyes and face toward the pointer, and down along the line as someone types. It is written straight to the element, as a
// render for every move of the mouse would be wasted.
export function useRobotGaze(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const robot = ref.current;
    const wantsStillness = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;
    if (!robot || wantsStillness) return;

    let typing: ReturnType<typeof setTimeout>;

    // From -1 to 1 each way, which the drawing turns into how far each part moves
    const look = (x: number, y: number) => {
      robot.style.setProperty("--look-x", x.toFixed(2));
      robot.style.setProperty("--look-y", y.toFixed(2));
    };

    const followPointer = ({ clientX, clientY }: MouseEvent) => {
      const { left, top, width, height } = robot.getBoundingClientRect();
      const x = (clientX - left - width / 2) / FULL_LOOK_PX;
      const y = (clientY - top - height / 2) / FULL_LOOK_PX;
      look(clamp(x), clamp(y));
    };

    const followTyping = ({ target }: Event) => {
      if (!isTextBox(target)) return;
      const column = (target.selectionStart ?? 0) % LINE_CHARACTERS;
      look((column / LINE_CHARACTERS) * 2 - 1, 1);
      robot.dataset.typing = "true";
      clearTimeout(typing);
      typing = setTimeout(() => delete robot.dataset.typing, TYPING_MS);
    };

    const lookAhead = () => look(0, 0);

    window.addEventListener("pointermove", followPointer, { passive: true });
    document.addEventListener("input", followTyping);
    document.documentElement.addEventListener("pointerleave", lookAhead);
    return () => {
      clearTimeout(typing);
      window.removeEventListener("pointermove", followPointer);
      document.removeEventListener("input", followTyping);
      document.documentElement.removeEventListener("pointerleave", lookAhead);
    };
  }, [ref]);
}
