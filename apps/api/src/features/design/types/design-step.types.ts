import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { ErrorFix } from "@/features/agent/types/agent-message.types";

// One step of a strategy being designed, as the page is told it: the words the AI says as it works, then each part of the design in the
// order it was made. The page draws each as it comes, so it watches the strategy being written. A new kind of step is a member here.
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
  // `label` is the rule in plain words, so the page needn't know how each kind is described
  | { type: "rule"; rule: RuleSpec; label: string }
  | { type: "note"; text: string }
  // The AI searched the stocks on Base: what for, and how many it found
  | { type: "search"; query: string; found: number }
  // The stocks the AI chose on Base for the strategy, by symbol, and why
  | { type: "stocks"; symbols: string[]; reason: string }
  // The AI couldn't design it, so what follows was read from the idea by fixed rules. `reason` is for the person.
  | ({ type: "fallback" } & Fallback)
  // The design is kept: the strategy now has its rules to read and confirm
  | { type: "done" }
  | { type: "error"; message: string };

export type DesignStepType = DesignStep["type"];

// Why the AI didn't design it all, for the person, and what puts that right when they can
export type Fallback = { reason: string; fix?: ErrorFix };
