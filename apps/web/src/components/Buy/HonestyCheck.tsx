import { VerdictPill } from "@/components/Report/VerdictPill";
import { formatPercent } from "@/lib/format";
import type { ResearchResult } from "@/lib/research/result";
import type { Report } from "@/types/report";

type HonestyCheckProps = {
  report?: Report;
  // What real research found, when it has: the check then says that, instead of the template's
  research?: Pick<ResearchResult, "verdict" | "checks">;
  chain: string;
};

const SAYS = "text-[13px] leading-5";

// What to be wary of before spending: the research's own findings, or, without any, what the example's numbers can't tell
export function HonestyCheck({ report, research, chain }: HonestyCheckProps) {
  if (!report)
    return (
      <p
        className={`bg-hover-bg border-hover-border rounded-xl border p-3.5 dark:bg-white/5 ${SAYS}`}
      >
        You are buying to hold, without research or a backtest. The price can
        fall, and nothing here sells for you. This spends test USDC on {chain},
        which has no value off the test network.
      </p>
    );
  const { panic, fits } = report.tolerance;

  return (
    <div className="bg-hover-bg border-hover-border flex flex-col gap-2 rounded-xl border p-3.5 dark:bg-white/5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-medium">Honesty check</span>
        {research?.verdict ? (
          <span className="text-[13px]">{research.verdict.label}</span>
        ) : (
          <VerdictPill verdict={report.verdict} plain />
        )}
      </div>

      {research && (
        <ul className={`flex flex-col gap-1.5 ${SAYS}`}>
          {research.checks
            .filter(({ tone }) => tone !== "good")
            .slice(0, 3)
            .map(({ text }) => (
              <li key={text}>{text}</li>
            ))}
        </ul>
      )}
      {!research && report.preview && (
        <p className={SAYS}>
          The research agent isn&apos;t connected yet, so these results are an
          example and there is no honesty check to show. Buying spends real test
          USDC from your wallet on {chain}, which has no value off the test
          network.
        </p>
      )}
      {!research && !report.preview && (
        <p className={SAYS}>
          Beats holding the S&amp;P 500 in the backtest,{" "}
          {panic === undefined
            ? "but"
            : fits
              ? `fits your ${formatPercent(panic)}, but`
              : `is past your ${formatPercent(panic)}, and`}{" "}
          most of the return is market risk, not skill.
        </p>
      )}
    </div>
  );
}
