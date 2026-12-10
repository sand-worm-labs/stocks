import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";
import type { ResearchResult } from "@/lib/research/result";
import { cn } from "@/lib/utils";

const TONE_DOT = {
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
};

type ResultHeaderProps = Pick<
  ResearchResult,
  "headline" | "summary" | "verdict" | "isExample"
> & {
  // The notebook block where the answer is worked out
  answerLink: string | undefined;
};

// The answer, in a line and then a paragraph, and where it was worked out
export function ResultHeader({
  headline,
  summary,
  verdict,
  isExample,
  answerLink,
}: ResultHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      <h2 className="text-[28px] leading-9 font-semibold tracking-tight md:text-4xl md:leading-[44px]">
        {headline}
      </h2>
      {verdict && (
        <p className="flex items-center gap-2 text-base font-medium">
          <span
            aria-hidden="true"
            className={cn(
              "size-2.5 flex-none rounded-full",
              TONE_DOT[verdict.tone]
            )}
          />
          {verdict.label}
        </p>
      )}
      <p className="text-ink-200 max-w-2xl text-base leading-7">{summary}</p>
      {answerLink && (
        <PublicNotebookLink
          url={answerLink}
          className="text-ink-400 hover:text-ink-100 w-fit text-xs transition-colors print:hidden"
        >
          See how it was worked out ↗
        </PublicNotebookLink>
      )}
      {isExample && (
        <p
          role="note"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[13px] leading-5 text-amber-900"
        >
          <strong className="font-medium">Test data.</strong> These numbers are
          made up to try the connection. They say nothing about this strategy.
        </p>
      )}
    </header>
  );
}
