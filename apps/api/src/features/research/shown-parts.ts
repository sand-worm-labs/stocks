import type { RunPart } from "./types/research-chat.types";

// What the person reads of a run's progress in Stocks: everything but the thinking aloud. Which cells are worth seeing is not decided here:
// the agent puts those on the notebook's dashboard.
export const isShownPart = (part: RunPart) => part.type !== "thinking";
