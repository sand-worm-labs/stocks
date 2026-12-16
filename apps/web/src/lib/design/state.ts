import type { DesignAction, DesignState, DesignStep } from "@/types/design";

export const initialDesign: DesignState = {
  phase: "starting",
  said: "",
  findings: [],
  rules: [],
  actions: [],
};

// What the panel lists for a step: what the AI made, in a few words. Words and the end aren't listed. The API keeps the same lines in the
// strategy's chat (apps/api/src/features/design/design-activity.ts), so the two are kept alike.
function describeAction(step: DesignStep) {
  switch (step.type) {
    case "finding":
      return step.text;
    case "name":
      return `Named it “${step.name}”`;
    case "focus":
      return step.include.length
        ? `Building around ${step.include.join(", ")}`
        : `Set the goal: ${step.goal}`;
    case "search":
      return `Searched Base for ${step.query}: ${step.found ? `${step.found} found` : "nothing"}`;
    case "stocks":
      return step.symbols.length
        ? `Chose ${step.symbols.join(", ")}`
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

function withAction(state: DesignState, step: DesignStep): DesignAction[] {
  const text = describeAction(step);
  if (!text) return state.actions;
  const isRead = step.type === "search" || step.type === "finding";
  const action: DesignAction = {
    id: state.actions.length + 1,
    tool: step.type,
    kind: isRead ? "read" : "write",
    text,
    isError: step.type === "fallback",
    ...(step.type === "fallback" && step.fix && { fix: step.fix }),
  };
  return [...state.actions, action];
}

/// The design with one more step in. Every step is drawn where it belongs; a step that comes after the end changes nothing.
export function applyDesignStep(
  state: DesignState,
  step: DesignStep
): DesignState {
  if (state.phase === "done" || state.phase === "failed") return state;

  const next = {
    ...state,
    phase: "designing" as const,
    actions: withAction(state, step),
  };
  switch (step.type) {
    case "text":
      return { ...next, said: state.said + step.text };
    case "finding": {
      const { text, url } = step;
      return { ...next, findings: [...state.findings, { text, url }] };
    }
    case "name":
      return { ...next, name: step.name };
    case "focus": {
      const { type: _type, ...focus } = step;
      return { ...next, focus };
    }
    case "search":
      return next;
    case "stocks":
      return {
        ...next,
        stocks: { symbols: step.symbols, reason: step.reason },
      };
    case "rule":
      return {
        ...next,
        rules: [...state.rules, { rule: step.rule, label: step.label }],
      };
    case "note":
      return { ...next, note: step.text };
    case "fallback": {
      const { type: _type, ...fallback } = step;
      return { ...next, fallback };
    }
    case "done":
      return { ...next, phase: "done" };
    case "error":
      return { ...next, phase: "failed", error: step.message };
  }
}
