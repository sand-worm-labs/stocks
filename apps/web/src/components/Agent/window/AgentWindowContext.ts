"use client";

import { createContext, type PointerEvent, useContext } from "react";

type AgentWindowValue = {
  isFloating: boolean;
  // Floats a docked panel, or docks a floating one
  toggle: () => void;
  // The panel's header is what it is dragged by
  startDrag: (event: PointerEvent<HTMLElement>) => void;
};

// Missing where the agent isn't in a window of its own
export const AgentWindowContext = createContext<AgentWindowValue | undefined>(
  undefined
);

export const useAgentWindow = () => useContext(AgentWindowContext);
