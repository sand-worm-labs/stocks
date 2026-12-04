import Link from "next/link";
import { PiArrowUpRight } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import type { ResearchResult } from "@/lib/research/result";

import { ResearchResultView } from "./ResearchResultView";

type ReportSummaryProps = {
  id: string;
  result: ResearchResult;
  amount: number;
};

// The report's answer, in the workspace: the verdict, the checks and what it would take to buy. How it did on past prices is the Backtest
// tile's, and the document to save or send is a page of its own.
export function ReportSummary({ id, result, amount }: ReportSummaryProps) {
  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/strategies/${id}/report`}
        className={buttonVariants({
          intent: "outline",
          size: "compact",
          className: "self-start",
        })}
      >
        Full report, PDF and share
        <PiArrowUpRight size={14} aria-hidden="true" />
      </Link>
      <ResearchResultView result={result} amount={amount} show="answer" />
    </div>
  );
}
