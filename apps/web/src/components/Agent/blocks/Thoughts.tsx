"use client";

import { type ReactNode, useState } from "react";
import { PiBrain, PiCaretRight } from "react-icons/pi";

import { cn } from "@/lib/utils";

type ThoughtsProps = {
  // Whose work this is
  title: ReactNode;
  // Said beside the title, open or shut: how the work is going
  aside?: ReactNode;
  // What is still said while shut, as it shouldn't take a tap to find
  whenShut?: ReactNode;
  isStartingOpen?: boolean;
  children: ReactNode;
};

// An agent's steps, folded into one line: the answer is what is read, and how it got there is a tap away
export function Thoughts({
  title,
  aside,
  whenShut,
  isStartingOpen = false,
  children,
}: ThoughtsProps) {
  const [isOpen, setOpen] = useState(isStartingOpen);

  const hasBelow = isOpen || Boolean(whenShut);

  return (
    <div className="border-border-secondary dark:border-border-tertiary overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-center gap-x-2 px-2.5 py-1.5 text-[12.5px]">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setOpen(open => !open)}
          className="hover:text-ink-100 text-ink-400 flex items-center gap-2 font-semibold transition-colors"
        >
          <PiBrain
            aria-hidden="true"
            size={13}
            className="flex-none text-[#7F77DD]"
          />
          {title}
          <PiCaretRight
            aria-hidden="true"
            size={10}
            className={cn(
              "flex-none transition-transform duration-200",
              isOpen && "rotate-90"
            )}
          />
        </button>
        {aside}
      </div>
      {hasBelow && (
        <div className="border-border-secondary dark:border-border-tertiary flex flex-col gap-1.5 border-t px-2.5 py-2 empty:hidden">
          {isOpen ? children : whenShut}
        </div>
      )}
    </div>
  );
}
