import { createContext, useContext } from "react";

type Rail = {
  // The shut panel's strip, for what is in the panel to put its icons in. None while the panel is open.
  slot: HTMLElement | null;
  // Opens the panel again
  show: () => void;
};

export const RailContext = createContext<Rail>({ slot: null, show: () => {} });
export const useRail = () => useContext(RailContext);

// One icon of a shut panel
export const RAIL_BUTTON =
  "hover:bg-hover-bg flex size-10 flex-none items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-white/5";
