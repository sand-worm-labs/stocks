import type { ComponentType, ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { type SectionId, getSectionNumber } from "@/lib/research/outline";

export type Icon = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;

type SectionHeadingProps = {
  icon: Icon;
  title: string;
  tip?: string;
  link?: string;
  section?: SectionId;
};

// A part of the report is headed with its number, which is its number in the notebook too, and links to its own block there
export function SectionHeading({
  icon: Icon,
  title,
  tip,
  link,
  section,
}: SectionHeadingProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2.5 text-base font-medium tracking-tight">
        <span
          aria-hidden="true"
          className="bg-inputBg text-ink-200 flex size-8 flex-none items-center justify-center rounded-lg"
        >
          <Icon size={18} aria-hidden />
        </span>
        {section && (
          <span
            aria-hidden="true"
            className="text-ink-300 text-sm font-normal tabular-nums"
          >
            {getSectionNumber(section)}
          </span>
        )}
        {title}
        {tip && <InfoTip label={title}>{tip}</InfoTip>}
      </h2>
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-ink-400 hover:text-ink-100 text-xs whitespace-nowrap transition-colors"
        >
          Open in notebook ↗
        </a>
      )}
    </div>
  );
}

export function ResultSection({ children }: { children: ReactNode }) {
  return (
    <Card raised className="flex flex-col gap-4 p-5 md:p-6">
      {children}
    </Card>
  );
}
