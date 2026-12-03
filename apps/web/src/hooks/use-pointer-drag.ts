import { useCallback, useEffect, useRef } from "react";

type Moved = (dx: number, dy: number) => void;

// Follows the pointer from where it went down until it is let go, wherever on the page it goes. Says how far it has come from the start.
export function usePointerDrag() {
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  return useCallback(
    (
      start: { clientX: number; clientY: number },
      onMove: Moved,
      onEnd: () => void
    ) => {
      stop.current?.();
      const move = (event: PointerEvent) =>
        onMove(event.clientX - start.clientX, event.clientY - start.clientY);
      const end = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        document.body.style.userSelect = "";
        delete document.body.dataset.dragging;
        stop.current = undefined;
        onEnd();
      };
      // So the text it passes over isn't selected, and nothing eases along behind the pointer
      document.body.style.userSelect = "none";
      document.body.dataset.dragging = "";
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      stop.current = end;
    },
    []
  );
}
