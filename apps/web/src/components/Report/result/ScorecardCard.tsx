import { PiGauge } from "react-icons/pi";

import { PARTS } from "@/lib/playbook/parts";
import type { ResearchResult } from "@/lib/research/result";

import { ResultSection, SectionHeading } from "./SectionFrame";
import {
  ReportTable,
  ReportTableCell,
  ReportTableHead,
  ReportTableRow,
} from "../ReportTable";

type ScorecardCardProps = {
  scorecard: NonNullable<ResearchResult["scorecard"]>;
  link: string | undefined;
};

const formatMark = (mark?: number) =>
  mark === undefined ? "—" : Math.round(mark);

// The marks as they stood when the test was run. Today's are with the strategy's stocks, and the working is in the notebook.
export function ScorecardCard({
  scorecard: { asOf, stocks },
  link,
}: ScorecardCardProps) {
  // A part no stock was marked on is a column of dashes, so it is left out
  const shown = PARTS.filter(({ part }) =>
    stocks.some(({ parts }) => parts[part] !== undefined)
  );

  return (
    <ResultSection>
      <SectionHeading
        icon={PiGauge}
        title="How they scored"
        tip="Each stock out of 100 on fixed scales, from its price, its filings, what its directors bought and the news. It describes what had happened by that day, not what comes next."
        link={link}
      />
      <ReportTable>
        <thead>
          <ReportTableRow>
            <ReportTableHead>Stock</ReportTableHead>
            <ReportTableHead>Score</ReportTableHead>
            {shown.map(({ part, label, means }) => (
              <ReportTableHead key={part}>
                <span title={means}>{label}</span>
              </ReportTableHead>
            ))}
          </ReportTableRow>
        </thead>
        <tbody>
          {stocks.map(({ symbol, score, parts }) => (
            <ReportTableRow key={symbol}>
              <ReportTableCell className="font-medium">
                {symbol}
              </ReportTableCell>
              <ReportTableCell className="font-medium tabular-nums">
                {formatMark(score)}
              </ReportTableCell>
              {shown.map(({ part }) => (
                <ReportTableCell key={part} className="tabular-nums">
                  {formatMark(parts[part])}
                </ReportTableCell>
              ))}
            </ReportTableRow>
          ))}
        </tbody>
      </ReportTable>
      <p className="text-ink-400 text-[13px] leading-5">
        As they stood on {asOf}. The news counts only if you chose to count it.
      </p>
    </ResultSection>
  );
}
