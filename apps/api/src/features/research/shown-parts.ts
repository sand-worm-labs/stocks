import type { RunPart } from "./types/research-chat.types";

// The agent is asked to title a cell that only gets things ready "Setup: …". The rest are the other ways one is usually titled.
const SETUP_TITLE =
  /^\s*(set ?up|imports?|install|helpers?|config|load(ing)?)\b/i;
const CODE_CELLS = ["python", "sql"];

export const isSetupTitle = (title: string) => SETUP_TITLE.test(title);

// What the person reads of a run in Stocks: what was said and found. Setting up and thinking aloud are not shown; the setup cells are still in
// the notebook. A cell of no stated kind is taken to be code.
export function isShownPart(part: RunPart) {
  if (part.type === "thinking") return false;
  if (part.type !== "action") return true;

  const kind = part.blockType?.toLowerCase() ?? "python";
  if (!CODE_CELLS.includes(kind)) return true;
  return !isSetupTitle(part.title);
}
