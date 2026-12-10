import type { ComponentType, ReactNode } from "react";
import { PiArrowUpRight } from "react-icons/pi";

import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { getSectionNumber, type SectionId } from "@/lib/research/outline";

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
      <h2 className="flex min-w-0 items-center gap-2.5 text-base leading-snug font-medium tracking-tight">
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
        <PublicNotebookLink
          url={link}
          aria-label="Open in notebook"
          className="text-ink-400 hover:text-ink-100 flex flex-none items-center gap-1 text-xs whitespace-nowrap transition-colors max-sm:-m-2 max-sm:p-2"
        >
          {/* On a phone only the arrow shows, so the title keeps the row */}
          <span className="max-sm:hidden">Open in notebook</span>
          <PiArrowUpRight size={14} aria-hidden="true" />
        </PublicNotebookLink>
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
