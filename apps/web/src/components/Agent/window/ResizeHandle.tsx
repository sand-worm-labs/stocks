import type { KeyboardEvent, PointerEvent } from "react";

import type { Edge } from "@/lib/agent/window";
import { cn } from "@/lib/utils";

// How far one press of an arrow key moves a side
const KEY_STEP = 24;

const PLACE: Record<Edge, string> = {
  n: "inset-x-3 top-0 h-1.5 cursor-ns-resize",
  s: "inset-x-3 bottom-0 h-1.5 cursor-ns-resize",
  e: "inset-y-3 right-0 w-1.5 cursor-ew-resize",
  w: "inset-y-3 left-0 w-1.5 cursor-ew-resize",
  ne: "top-0 right-0 size-3 cursor-nesw-resize",
  sw: "bottom-0 left-0 size-3 cursor-nesw-resize",
  nw: "top-0 left-0 size-3 cursor-nwse-resize",
  se: "right-0 bottom-0 size-3 cursor-nwse-resize",
};

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

type ResizeHandleProps = {
  edge: Edge;
  // Given for the handles the keyboard can reach
  label?: string;
  onPointerDown: (event: PointerEvent) => void;
  onNudge?: (dx: number, dy: number) => void;
};

export function ResizeHandle({
  edge,
  label,
  onPointerDown,
  onNudge,
}: ResizeHandleProps) {
  const onKeyDown = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    if (!arrow || !onNudge) return;
    event.preventDefault();
    onNudge(...arrow);
  };

  return (
    <div
      role={label ? "separator" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      tabIndex={label ? 0 : undefined}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      className={cn(
        "hover:bg-primary/30 focus-visible:bg-primary/40 absolute z-50 hidden touch-none outline-none lg:block",
        PLACE[edge]
      )}
    />
  );
}
