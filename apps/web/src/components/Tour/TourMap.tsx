import type { ComponentType } from "react";

import { cn } from "@/lib/utils";

export type TourPart = {
  icon: ComponentType<{ size?: number; className?: string }>;
  tint: string;
  label: string;
  note: string;
};

// A small map of a screen a person only has once they've made a strategy, so the tour can't point at it
export function TourMap({ parts }: { parts: TourPart[] }) {
  return (
    <ul className="mt-4 flex flex-col gap-1.5">
      {parts.map(({ icon: Icon, tint, label, note }) => (
        <li
          key={label}
          className="border-border-secondary dark:border-border-tertiary flex items-center gap-3 rounded-2xl border px-3.5 py-2"
        >
          <Icon size={18} className={cn("flex-none", tint)} />
          <span className="text-ink-100 w-18 flex-none text-sm font-medium">
            {label}
          </span>
          <span className="text-ink-400 text-[13px] leading-5">{note}</span>
        </li>
      ))}
    </ul>
  );
}
