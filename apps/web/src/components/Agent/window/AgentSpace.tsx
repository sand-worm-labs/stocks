"use client";

import type { CSSProperties, ReactNode } from "react";

import { useAgentWindowState } from "@/hooks/use-agent-window-state";
import { useViewport } from "@/hooks/use-viewport";
import { clampDockedWidth } from "@/lib/agent/window";
import { cn } from "@/lib/utils";

type AgentSpaceProps = {
  // Whether the agent is on screen, so room is made for it when docked
  isOpen: boolean;
  // Whether the page eases over as the room opens and closes
  isAnimated?: boolean;
  children: ReactNode;
};

// The page beside the agent. A docked panel has its room kept for it, at the width the person gave it; a floating one lies over the page.
export function AgentSpace({ isOpen, isAnimated, children }: AgentSpaceProps) {
  const { mode, width } = useAgentWindowState();
  const viewport = useViewport();
  const panelVars = {
    "--panel": `${clampDockedWidth(width, viewport)}px`,
  } as CSSProperties; // a CSS variable isn't in the style type

  return (
    <div
      style={panelVars}
      className={cn(
        "flex flex-col gap-6",
        isAnimated &&
          "in-data-dragging:transition-none motion-reduce:transition-none lg:transition-[padding] lg:duration-300 lg:ease-in-out",
        isOpen && mode === "docked" && "lg:pr-panel"
      )}
    >
      {children}
    </div>
  );
}
