import type { ReactNode } from "react";

import { displayFont } from "@/config/fonts";
import { cn } from "@/lib/utils";

type StepHeadingProps = {
  eyebrow?: string;
  title: ReactNode;
  support?: ReactNode;
};

// The serif only comes in regular, so a thin outline of its own colour makes it heavier without a fake bold smearing it.
// What a step asks: a large plain line above, the question large in the display serif, and a lighter line saying why or how.
// The small lines are dark enough to read on the aurora behind them.
export function StepHeading({ eyebrow, title, support }: StepHeadingProps) {
  return (
    <div className="flex max-w-4xl flex-col items-center gap-4 text-center">
      {eyebrow && (
        <p className="text-ink-100 text-xl font-bold tracking-tight md:text-2xl">
          {eyebrow}
        </p>
      )}
      <h1
        className={cn(
          displayFont.className,
          "text-[40px] leading-[44px] font-normal tracking-tight text-balance [-webkit-text-stroke:1px_currentColor] md:text-[56px] md:leading-[60px] md:[-webkit-text-stroke:1.5px_currentColor]"
        )}
      >
        {title}
      </h1>
      {support && (
        <p className="text-ink-200 mt-1 max-w-lg text-lg leading-7 font-medium md:text-xl md:leading-8">
          {support}
        </p>
      )}
    </div>
  );
}
