import { PiSlidersHorizontal } from "react-icons/pi";

import type { ResearchResult } from "@/lib/research/result";

import { ResultSection, SectionHeading } from "./SectionFrame";

// What the test was run with and who chose each thing, so nothing the person didn't ask for reads as theirs
export function TestedWithCard({
  rows,
}: {
  rows: NonNullable<ResearchResult["testedWith"]>;
}) {
  return (
    <ResultSection>
      <SectionHeading
        icon={PiSlidersHorizontal}
        title="Tested with"
        tip="Each setting of this test. 'You chose' is something you set or asked for. 'Standard' is what the test does when you say nothing."
      />
      <dl className="flex flex-col gap-3">
        {rows.map(({ label, value, by }) => (
          <div
            key={label}
            className="flex flex-col gap-0.5 text-[15px] leading-6 sm:flex-row sm:items-baseline sm:gap-4"
          >
            <dt className="text-ink-300 sm:w-44 sm:flex-none">{label}</dt>
            <dd className="min-w-0 flex-1">{value}</dd>
            <dd className="text-ink-400 text-xs whitespace-nowrap">
              {by === "you" ? "You chose" : "Standard"}
            </dd>
          </div>
        ))}
      </dl>
    </ResultSection>
  );
}
