import type { ToolStep } from "@/features/agent/types/agent-message.types";

import type { DesignStep } from "./types/design-step.types";

const list = (items: string[]) => items.join(", ");

// What the person is told a step did, in a few words: the same list the page shows beside the AI's words while it designs
function describeStep(step: DesignStep) {
  switch (step.type) {
    case "finding":
      return step.text;
    case "name":
      return `Named it “${step.name}”`;
    case "focus":
      return step.include.length
        ? `Building around ${list(step.include)}`
        : `Set the goal: ${step.goal}`;
    case "search":
      return `Searched Base for ${step.query}: ${step.found ? `${step.found} found` : "nothing"}`;
    case "stocks":
      return step.symbols.length
        ? `Chose ${list(step.symbols)}`
        : "Found nothing on Base that fits";
    case "rule":
      return `Added a rule: ${step.label}`;
    case "note":
      return "Left you a note";
    case "fallback":
      return step.reason;
    default:
      return undefined;
  }
}

/// A step of the design as a line of what the AI did, kept in the strategy's chat so it stays after the design is done. Its words, the end
/// and a failure aren't lines: the words are kept as its message, and a failure is said by the fallback that follows it.
export function toToolStep(step: DesignStep): ToolStep | undefined {
  const text = describeStep(step);
  if (!text) return undefined;
  const isRead = step.type === "search" || step.type === "finding";
  const kind = isRead ? "read" : "write";
  const line: ToolStep = {
    tool: step.type,
    kind,
    text,
    isError: step.type === "fallback",
  };
  // A finding keeps its link, so its source is still there once the design is done
  return step.type === "finding" ? { ...line, url: step.url } : line;
}
