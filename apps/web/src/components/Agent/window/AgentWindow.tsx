"use client";

import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useRef,
} from "react";

import {
  keepAgentWindow,
  setAgentWindow,
  useAgentWindowState,
} from "@/hooks/use-agent-window-state";
import { useKeyboardArea } from "@/hooks/use-keyboard-area";
import { usePointerDrag } from "@/hooks/use-pointer-drag";
import { useViewport } from "@/hooks/use-viewport";
import {
  clampDockedWidth,
  clampRect,
  createFirstRect,
  DESKTOP_WIDTH,
  type Edge,
  EDGES,
  moveRect,
  type Rect,
  resizeRect,
} from "@/lib/agent/window";
import { cn } from "@/lib/utils";

import { AgentWindowContext } from "./AgentWindowContext";
import { ResizeHandle } from "./ResizeHandle";

// How far the header is dragged before a docked panel comes away, so a click on it does nothing
const PULL_TO_FLOAT = 8;

type AgentWindowProps = {
  // False for a drawer that is shut: out of sight and reach, its conversation kept
  isOpen?: boolean;
  // Whether a narrow screen is on its chat tab. There the panel takes the whole screen, whatever the drawer is doing.
  isOnPhone?: boolean;
  // A panel that slides in and out of its dock when asked for
  isDrawer?: boolean;
  children: ReactNode;
};

// The place the agent's panel is shown in. On a desktop it is docked to the right edge, where its width can be dragged, or pulled off by
// its header into a window that moves and resizes. It is one element either way, so nothing in the chat is lost as it moves.
export function AgentWindow({
  isOpen = true,
  isOnPhone = false,
  isDrawer,
  children,
}: AgentWindowProps) {
  const { mode, width, rect: kept } = useAgentWindowState();
  const viewport = useViewport();
  const drag = usePointerDrag();
  const panel = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardArea();

  const isDesktop = viewport.width >= DESKTOP_WIDTH;
  const isFloating = isDesktop && mode === "floating";
  const rect = clampRect(kept ?? createFirstRect(width, viewport), viewport);

  // With the keyboard up on a phone, the chat takes all that is left to see, over the header too
  const isTypingOnPhone = !isDesktop && isOnPhone && Boolean(keyboard);

  const floatWindow = (next: Rect) =>
    setAgentWindow({ mode: "floating", rect: next });

  const toggle = () => {
    if (isFloating) setAgentWindow({ mode: "docked" });
    else floatWindow(rect);
    keepAgentWindow();
  };

  const startDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement; // pointer events come from elements
    if (!isDesktop || event.button !== 0 || target.closest("a, button")) return;

    if (isFloating) {
      drag(
        event,
        (dx, dy) => floatWindow(moveRect(rect, dx, dy, viewport)),
        keepAgentWindow
      );
      return;
    }
    // Pulled off the dock: the window starts where the panel is, under the pointer
    const box = panel.current?.getBoundingClientRect();
    const from = clampRect(
      { ...rect, x: box?.left ?? rect.x, y: box?.top ?? rect.y },
      viewport
    );
    drag(
      event,
      (dx, dy) => {
        if (Math.hypot(dx, dy) < PULL_TO_FLOAT) return;
        floatWindow(moveRect(from, dx, dy, viewport));
      },
      keepAgentWindow
    );
  };

  const resizeDocked = (from: number, dx: number) =>
    setAgentWindow({ width: clampDockedWidth(from - dx, viewport) });

  const startResize = (event: ReactPointerEvent, edge: Edge) => {
    event.preventDefault();
    if (!isFloating) {
      const from = clampDockedWidth(width, viewport);
      drag(event, dx => resizeDocked(from, dx), keepAgentWindow);
      return;
    }
    drag(
      event,
      (dx, dy) => floatWindow(resizeRect(rect, edge, dx, dy, viewport)),
      keepAgentWindow
    );
  };

  const nudge = (edge: Edge, dx: number, dy: number) => {
    if (isFloating) floatWindow(resizeRect(rect, edge, dx, dy, viewport));
    else resizeDocked(clampDockedWidth(width, viewport), dx);
    keepAgentWindow();
  };

  return (
    <AgentWindowContext value={{ isFloating, toggle, startDrag }}>
      <div
        ref={panel}
        inert={isDesktop && !isOpen}
        data-agent-window={isFloating ? "floating" : "docked"}
        data-phone-chat={isOnPhone || undefined}
        style={
          isFloating
            ? {
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
              }
            : isTypingOnPhone
              ? keyboard
              : undefined
        }
        className={cn(
          // Under the header alone: the price strip is put away while the chat is open, to give the words its room
          "max-lg:fixed max-lg:inset-x-0 max-lg:top-16 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-20",
          isTypingOnPhone && "max-lg:z-50",
          // Invisible rather than gone, so the conversation is already scrolled to its end when the tab is opened
          !isOnPhone && "max-lg:invisible",
          !isOpen && "lg:invisible",
          isFloating
            ? "border-border-secondary dark:border-border-tertiary bg-block-surface fixed z-40 overflow-hidden rounded-2xl border shadow-[0_16px_48px_rgba(15,15,15,0.22)] [&_aside]:border-0"
            : "lg:fixed lg:inset-y-0 lg:top-[var(--shell-top)] lg:right-0 lg:z-30 lg:w-[var(--panel)]",
          !isFloating && isDrawer && "lg:overflow-hidden",
          !isFloating &&
            isDrawer &&
            "in-data-dragging:transition-none motion-reduce:transition-none lg:transition-[width,visibility] lg:duration-300 lg:ease-in-out",
          !isFloating && !isOpen && "lg:w-0"
        )}
      >
        {/* A drawer's content keeps its own width and is clipped by the edge as it opens */}
        <div
          className={cn(
            "h-full",
            !isFloating && isDrawer && "lg:w-[var(--panel)]"
          )}
        >
          {children}
        </div>
        {isOpen && !isFloating && (
          <ResizeHandle
            edge="w"
            label="Resize the agent panel"
            onPointerDown={event => startResize(event, "w")}
            onNudge={(dx, dy) => nudge("w", dx, dy)}
          />
        )}
        {isOpen &&
          isFloating &&
          EDGES.map(edge => (
            <ResizeHandle
              key={edge}
              edge={edge}
              label={edge === "se" ? "Resize the agent window" : undefined}
              onPointerDown={event => startResize(event, edge)}
              onNudge={(dx, dy) => nudge(edge, dx, dy)}
            />
          ))}
      </div>
    </AgentWindowContext>
  );
}
