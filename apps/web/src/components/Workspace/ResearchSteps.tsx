import { cn } from "@/lib/utils";
import type { AgentStep } from "@/types/agent";

const FILL: Partial<Record<AgentStep["state"], string>> = {
  done: "bg-mark w-full",
  running: "bg-mark w-1/2 animate-pulse",
};

// How far a run has got, one segment a step. The words beside it say which, so this is only for the eye.
export function ResearchSteps({ steps }: { steps: AgentStep[] }) {
  return (
    <div aria-hidden="true" className="flex gap-1">
      {steps.map(({ label, state }) => (
        <span
          key={label}
          title={label}
          className="bg-border-secondary dark:bg-border-tertiary h-1 flex-1 overflow-hidden rounded-full"
        >
          <span
            className={cn(
              "block h-full rounded-full transition-all duration-700",
              FILL[state] ?? "w-0"
            )}
          />
        </span>
      ))}
    </div>
  );
}
