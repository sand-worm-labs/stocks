import {
  PiCheckCircle,
  PiMinusCircle,
  PiScales,
  PiXCircle,
} from "react-icons/pi";

import type { ResearchResult } from "@/lib/research/result";
import { cn } from "@/lib/utils";

import { ResultSection, SectionHeading } from "./SectionFrame";

type Evidence = NonNullable<ResearchResult["evidence"]>;

// `said` is the mark in words, for someone who can't see it
const MARK = {
  yes: { icon: PiCheckCircle, color: "text-emerald-600", said: "Passed" },
  no: { icon: PiXCircle, color: "text-red-600", said: "Did not pass" },
  unknown: { icon: PiMinusCircle, color: "text-ink-400", said: "Not checked" },
};

// The checks behind the verdict at the top, each with what it found, and what the verdict is not
export function EvidenceCard({
  evidence: { checks, periods, caveat },
  link,
}: {
  evidence: Evidence;
  link: string | undefined;
}) {
  return (
    <ResultSection>
      <SectionHeading
        icon={PiScales}
        title="Does it hold up?"
        tip="The test tries to prove the result wrong. It holds up only when every check could be made and passed. It is weak when the past speaks against it."
        link={link}
      />
      <ul className="flex flex-col gap-3">
        {checks.map(({ label, passed, text }) => {
          const { icon: Mark, color, said } = MARK[passed];
          return (
            <li key={label} className="flex gap-3 text-[15px] leading-6">
              <span className={cn("mt-0.5 flex-none", color)}>
                <Mark size={20} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-medium">
                  {label}
                  <span className="sr-only">: {said}</span>
                </p>
                <p className="text-ink-200">{text}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {periods && (
        <p className="text-ink-200 text-[15px] leading-6">{periods}</p>
      )}
      <p className="text-ink-400 text-[13px] leading-5">{caveat}</p>
    </ResultSection>
  );
}
