import type { RuleSpec } from "@/lib/rules/spec";
import type { ErrorFix, ToolStep } from "@/types/agent";

// One step of a strategy being designed by the person's AI, as the API streams it (apps/api/src/features/design/types). The page draws each
// as it comes.
export type DesignStep =
  | { type: "text"; text: string }
  // One thing the web said about the idea before any rule was written, with the page it came from
  | { type: "finding"; text: string; url: string }
  | { type: "name"; name: string }
  | {
      type: "focus";
      goal: string;
      horizon: string;
      include: string[];
      avoid: string[];
    }
  | { type: "rule"; rule: RuleSpec; label: string }
  | { type: "note"; text: string }
  // The AI searched the stocks on Base, and how many it found
  | { type: "search"; query: string; found: number }
  // The stocks it chose on Base, by ticker, and why
  | { type: "stocks"; symbols: string[]; reason: string }
  // The AI couldn't design it, so what follows was read from the idea by fixed rules
  | ({ type: "fallback" } & Fallback)
  | { type: "done" }
  | { type: "error"; message: string };

// Why the AI didn't design it all, and what puts that right when the person can
export type Fallback = { reason: string; fix?: ErrorFix };

export type DesignFocus = Omit<Extract<DesignStep, { type: "focus" }>, "type">;

// What the AI has done so far, one entry for each thing it made, in order. Each is a step as the strategy's chat keeps it, so the panel
// draws the same card while designing as the chat does afterwards.
export type DesignAction = ToolStep & { id: number };

export type Finding = { text: string; url: string };

export type DesignPhase = "starting" | "designing" | "done" | "failed";

// The design as the page draws it: built up one step at a time, from nothing
export type DesignState = {
  phase: DesignPhase;
  said: string;
  // What the research found, which comes before the rules
  findings: Finding[];
  name?: string;
  focus?: DesignFocus;
  // Missing until the AI has chosen; an empty list when it found nothing on Base that fits
  stocks?: { symbols: string[]; reason: string };
  rules: { rule: RuleSpec; label: string }[];
  note?: string;
  fallback?: Fallback;
  error?: string;
  actions: DesignAction[];
};
