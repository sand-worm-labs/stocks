import { Fragment } from "react";
import { PiCheckBold } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";
import { FLOW_STEPS, type FlowStepId } from "@/constants/flow";
import { cn } from "@/lib/utils";

type StepProgressProps = {
  current: FlowStepId;
  portfolioId?: string;
};

export function StepProgress({ current, portfolioId }: StepProgressProps) {
  const index = FLOW_STEPS.findIndex(({ id }) => id === current);

  return (
    <nav
      aria-label="Progress"
      data-tour="flow-steps"
      className="flex flex-wrap items-center justify-center gap-2.5"
    >
      {FLOW_STEPS.map(({ id, label, route }, i) => {
        const isDone = i < index;
        const isCurrent = i === index;
        const body = (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 flex-none items-center justify-center rounded-full border text-sm font-medium",
                isDone || isCurrent
                  ? "bg-base-400 border-base-400 text-primary-foreground dark:border-white dark:bg-white dark:text-black"
                  : "border-border-secondary bg-block-surface text-ink-300 dark:border-border-tertiary"
              )}
            >
              {isDone ? <PiCheckBold size={14} /> : i + 1}
            </span>
            {/* On a phone only the current step has room for its name; the others keep it for screen readers */}
            <span className={cn(!isCurrent && "sr-only sm:not-sr-only")}>
              {label}
            </span>
          </>
        );
        const className = cn(
          "inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap",
          isCurrent || isDone ? "text-ink-100" : "text-ink-300"
        );

        return (
          <Fragment key={id}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className="bg-border-secondary dark:bg-border-tertiary h-px max-w-12 min-w-3 flex-1"
              />
            )}
            {isDone && portfolioId ? (
              <AppLink
                route={route}
                slug={portfolioId}
                className={cn(className, "transition-opacity hover:opacity-70")}
              >
                {body}
              </AppLink>
            ) : (
              <span
                aria-current={isCurrent ? "step" : undefined}
                className={className}
              >
                {body}
              </span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
