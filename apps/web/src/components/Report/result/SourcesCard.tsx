import { PiArrowUpRight, PiBooks } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";
import { SourceLogo } from "@/components/SourceLink/SourceLogo";
import type { ResearchResult } from "@/lib/research/result";

import { ResultSection, SectionHeading } from "./SectionFrame";
import {
  ReportTable,
  ReportTableCell,
  ReportTableHead,
  ReportTableRow,
} from "../ReportTable";

type SourcesCardProps = Pick<
  ResearchResult,
  "sources" | "notebook" | "dataNote"
> & { link: string | undefined };

// Where each fact came from, and the notebook that holds every calculation
export function SourcesCard({
  sources,
  notebook,
  dataNote,
  link,
}: SourcesCardProps) {
  return (
    <ResultSection>
      <SectionHeading
        icon={PiBooks}
        title="Sources"
        tip="Where each fact in this report came from. The Sandworm notebook holds every calculation, so any number here can be opened and re-run."
        link={link}
        section="sources"
      />
      <ReportTable>
        <thead>
          <ReportTableRow>
            <ReportTableHead>Source</ReportTableHead>
            <ReportTableHead>What it was used for</ReportTableHead>
          </ReportTableRow>
        </thead>
        <tbody>
          {sources.map(({ name, title, url, note }) => (
            <ReportTableRow key={name}>
              <ReportTableCell className="w-56 align-top">
                <span className="flex items-center gap-2.5 font-medium">
                  <SourceLogo name={name} url={url} />
                  {name}
                </span>
              </ReportTableCell>
              <ReportTableCell className="leading-6 whitespace-normal">
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {title}
                  </a>
                ) : (
                  title
                )}
                {note && (
                  <span className="text-ink-400 block text-xs">{note}</span>
                )}
              </ReportTableCell>
            </ReportTableRow>
          ))}
        </tbody>
      </ReportTable>
      <div className="flex flex-wrap items-center gap-2">
        <PublicNotebookLink
          url={notebook.url}
          className={buttonVariants({ intent: "outline", size: "compact" })}
        >
          Open the research notebook
          <PiArrowUpRight size={14} aria-hidden="true" />
        </PublicNotebookLink>
      </div>
      {dataNote && <p className="text-ink-400 text-xs">{dataNote}</p>}
    </ResultSection>
  );
}
