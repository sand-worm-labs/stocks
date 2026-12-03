import {
  PiCheckCircle,
  PiClipboardText,
  PiWarningCircle,
  PiXCircle,
} from "react-icons/pi";

import type { ResearchResult } from "@/lib/research/result";
import { cn } from "@/lib/utils";

import { ResultSection, SectionHeading } from "./SectionFrame";

type Checks = ResearchResult["checks"];

const SHOWN_CHECKS = 4;

const TONE_ICON = {
  good: { icon: PiCheckCircle, color: "text-emerald-600" },
  warn: { icon: PiWarningCircle, color: "text-amber-600" },
  bad: { icon: PiXCircle, color: "text-red-600" },
};

function CheckItems({
  checks,
  className,
}: {
  checks: Checks;
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {checks.map(({ tone, text }) => {
        const { icon: Icon, color } = TONE_ICON[tone];
        return (
          <li key={text} className="flex gap-3 text-[15px] leading-6">
            <span className={cn("mt-0.5 flex-none", color)}>
              <Icon size={20} aria-hidden />
            </span>
            {text}
          </li>
        );
      })}
    </ul>
  );
}

type ChecksCardProps = { checks: Checks; link: string | undefined };

// The first few findings, the rest folded away on screen and all of them on paper
export function ChecksCard({ checks, link }: ChecksCardProps) {
  const rest = checks.slice(SHOWN_CHECKS);

  return (
    <ResultSection>
      <SectionHeading
        icon={PiClipboardText}
        title="What the numbers say"
        tip="Each line is worked out from the notebook's numbers and from what you asked for. Amber and red lines are the ones to read twice."
        link={link}
        section="checks"
      />
      <CheckItems checks={checks.slice(0, SHOWN_CHECKS)} />
      {rest.length > 0 && (
        <>
          <CheckItems checks={rest} className="hidden print:flex" />
          <details className="group print:hidden">
            <summary className="text-ink-400 hover:text-ink-100 cursor-pointer text-[13px]">
              Show {rest.length} more
            </summary>
            <CheckItems checks={rest} className="mt-3" />
          </details>
        </>
      )}
    </ResultSection>
  );
}
