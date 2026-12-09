"use client";

import { type MouseEvent, type ReactNode, useState } from "react";
import { PiStack } from "react-icons/pi";

import { getButtonClassName } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

type VersionsShellProps = {
  // Which one is shown, as "Version 2" or "Backtest v3"
  title: string;
  count: number;
  note: string;
  // Beside the button, such as the link to every source
  aside?: ReactNode;
  // The cards, newest first, listed when the button is pressed
  children: ReactNode;
};

// The one way versions are shown, for rules, backtests and reports alike, laid out as the rule editor is: which one is shown on the left,
// and on the right a button that lists every version, as Add a rule lists the rules
export function VersionsShell({
  title,
  count,
  note,
  aside,
  children,
}: VersionsShellProps) {
  const [open, setOpen] = useState(false);

  // Moving to a version closes the list, so the page under it is seen to change
  const closeOnChoice = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("button")) setOpen(false);
  };

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-[15px] font-medium">
          {title}
          {count > 1 && <span className="text-ink-400"> of {count}</span>}
        </p>
        <p className="text-ink-400 text-xs leading-5">{note}</p>
      </div>
      <div className="flex flex-none items-center gap-3">
        {aside}
        {count > 1 && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              className={getButtonClassName({
                variant: "secondary",
                className: "h-9 gap-1.5 font-medium",
              })}
            >
              <PiStack aria-hidden="true" size={14} />
              All versions
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="max-h-[70vh] w-[min(440px,calc(100vw-2rem))] overflow-y-auto p-3"
            >
              <ol className="flex flex-col gap-3" onClick={closeOnChoice}>
                {children}
              </ol>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}
