"use client";

import { type ReactNode, useState } from "react";
import { PiCaretDown, PiSparkle } from "react-icons/pi";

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

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setOpen(open => !open)}
          className="hover:bg-hover-bg -ml-2 flex items-center gap-2 rounded-full px-2 py-1 font-medium transition-colors"
        >
          <PiSparkle aria-hidden="true" className="text-mark flex-none" />
          {title}
          <PiCaretDown
            aria-hidden="true"
            className={cn(
              "text-ink-400 flex-none transition-transform",
              isOpen && "rotate-180"
            )}
          />
        </button>
        {aside}
      </div>
      {isOpen && children}
      {!isOpen && whenShut}
    </div>
  );
}
