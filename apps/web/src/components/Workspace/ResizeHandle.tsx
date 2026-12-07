"use client";

import { type KeyboardEvent, type PointerEvent, useRef } from "react";

import { usePointerDrag } from "@/hooks/use-pointer-drag";
import { cn } from "@/lib/utils";

// How far one press of an arrow key moves the edge
const KEY_STEP = 24;
// Kept for the conversation, so a side can't be dragged over it
const CHAT_MIN = 352;

type ResizeHandleProps = {
  // The panel whose width it sets, which is on one side of it or the other
  side: "left" | "right";
  label: string;
  min: number;
  isDisabled: boolean;
  // Given nothing to go back to the usual width
  onResize: (width: number | null) => void;
};

// The width of the element the handle gives to, and of the conversation, as they are on screen now
function measure(handle: HTMLElement, side: ResizeHandleProps["side"]) {
  const panel =
    side === "left" ? handle.previousElementSibling : handle.nextElementSibling;
  const chat =
    side === "left" ? handle.nextElementSibling : handle.previousElementSibling;
  const width = panel?.getBoundingClientRect().width ?? 0;
  const chatWidth = chat?.getBoundingClientRect().width ?? 0;
  return { width, max: width + Math.max(chatWidth - CHAT_MIN, 0) };
}

// The gap between two panels, which is dragged to make one wider and the other narrower
export function ResizeHandle({
  side,
  label,
  min,
  isDisabled,
  onResize,
}: ResizeHandleProps) {
  const drag = usePointerDrag();
  const handle = useRef<HTMLDivElement>(null);
  // The right panel grows as its edge moves left
  const direction = side === "left" ? 1 : -1;

  const createResizer = () => {
    const { width, max } = measure(handle.current!, side);
    return (moved: number) => {
      const wanted = width + moved * direction;
      onResize(Math.max(min, Math.min(wanted, max)));
    };
  };

  const startDrag = (event: PointerEvent) => {
    if (isDisabled || event.button !== 0) return;
    const moveBy = createResizer();
    drag(event, moveBy, () => {});
  };

  const nudge = (event: KeyboardEvent) => {
    const arrows: Record<string, number> = {
      ArrowLeft: -KEY_STEP,
      ArrowRight: KEY_STEP,
    };
    const moved = arrows[event.key];
    if (isDisabled || !moved) return;
    event.preventDefault();
    createResizer()(moved);
  };

  return (
    <div
      ref={handle}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-disabled={isDisabled}
      tabIndex={isDisabled ? -1 : 0}
      onPointerDown={startDrag}
      onKeyDown={nudge}
      onDoubleClick={() => onResize(null)}
      className={cn(
        "flex min-h-0 touch-none items-center justify-center outline-none max-lg:hidden print:hidden",
        !isDisabled && "group cursor-col-resize"
      )}
    >
      <span className="group-hover:bg-mark group-focus-visible:bg-mark h-10 w-1 rounded-full transition-colors" />
    </div>
  );
}
