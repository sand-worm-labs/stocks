import { PiListChecks } from "react-icons/pi";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import type { ResearchResult } from "@/lib/research/result";

import { ResultSection, SectionHeading } from "./SectionFrame";
import {
  ReportTable,
  ReportTableCell,
  ReportTableHead,
  ReportTableRow,
} from "../ReportTable";

type SelectionCardProps = {
  selection: ResearchResult["selection"];
  link: string | undefined;
};

// Why each stock is in the strategy
export function SelectionCard({ selection, link }: SelectionCardProps) {
  return (
    <ResultSection>
      <SectionHeading
        icon={PiListChecks}
        title="Why these stocks"
        tip="Each was picked to match what you asked for. The test shows how each behaved on its own, which is evidence about the past, not a reason to expect more of the same."
        link={link}
        section="stocks"
      />
      <ReportTable>
        <thead>
          <ReportTableRow>
            <ReportTableHead>Stock</ReportTableHead>
            <ReportTableHead>Why it is in</ReportTableHead>
          </ReportTableRow>
        </thead>
        <tbody>
          {selection.map(({ symbol, name, text }) => (
            <ReportTableRow key={symbol}>
              <ReportTableCell className="w-48 align-top">
                <span className="flex items-center gap-2.5">
                  <StockAvatar symbol={symbol} className="size-7" />
                  <span className="flex flex-col leading-5">
                    <span className="font-medium">{symbol}</span>
                    {name && (
                      <span className="text-ink-400 text-xs">{name}</span>
                    )}
                  </span>
                </span>
              </ReportTableCell>
              <ReportTableCell className="text-ink-200 leading-6 whitespace-normal">
                {text}
              </ReportTableCell>
            </ReportTableRow>
          ))}
        </tbody>
      </ReportTable>
    </ResultSection>
  );
}
