"use client";

import Link from "next/link";
import {
  PiArrowSquareOut,
  PiSidebarSimple,
  PiSparkle,
  PiX,
} from "react-icons/pi";

import { useHasHeading } from "@/components/Workspace/HeadingContext";
import { cn } from "@/lib/utils";
import type { AgentScript } from "@/types/agent";

import { useAgentPanel } from "./AgentPanelContext";
import { useAgentWindow } from "./window/AgentWindowContext";

const HEADER_BUTTON =
  "text-ink-400 hover:text-ink-100 hover:bg-hover-bg size-7 flex-none items-center justify-center rounded-lg transition-colors";

export function AgentHeader({
  activityHref,
}: Pick<AgentScript, "activityHref">) {
  const { close } = useAgentPanel();
  const frame = useAgentWindow();
  const hasHeading = useHasHeading();
  const FrameIcon = frame?.isFloating ? PiSidebarSimple : PiArrowSquareOut;
  const frameAction = frame?.isFloating
    ? "Dock the agent to the side"
    : "Pop the agent out";

  // Kept where it can be moved or closed, as its buttons are the way to
  if (hasHeading && !frame && !close) return null;

  return (
    <header
      onPointerDown={frame?.startDrag}
      className={cn(
        "border-border-secondary dark:border-border-tertiary flex h-11 flex-none items-center gap-2 border-b px-4",
        frame && "lg:cursor-grab lg:touch-none lg:active:cursor-grabbing"
      )}
    >
      <PiSparkle
        size={18}
        aria-hidden="true"
        className="text-ink-400 flex-none"
      />
      <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] leading-tight font-medium">
        {activityHref && (
          <>
            <Link
              href={activityHref}
              className="text-ink-450 hover:text-ink-100 flex-none transition-colors"
            >
              Activity
            </Link>
            <span
              aria-hidden="true"
              className="bg-ink-300 size-1 flex-none rounded-full"
            />
          </>
        )}
        <h2 className="truncate">Sandworm agent</h2>
      </div>
      {/* Dragging is for a mouse; this does the same from the keyboard. Only where the panel can move. */}
      {frame && (
        <button
          type="button"
          aria-label={frameAction}
          title={frameAction}
          onClick={frame.toggle}
          className={cn(HEADER_BUTTON, "hidden lg:flex")}
        >
          <FrameIcon size={15} aria-hidden="true" />
        </button>
      )}
      {close && (
        <button
          type="button"
          aria-label="Close the agent"
          onClick={close}
          // On a narrow screen the tabs are the way out
          className={cn(HEADER_BUTTON, "hidden lg:flex")}
        >
          <PiX size={15} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}
