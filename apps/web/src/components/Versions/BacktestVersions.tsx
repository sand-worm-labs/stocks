"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { PiLinkSimple } from "react-icons/pi";

import { ReportSummary } from "@/components/Report/ReportSummary";
import { ResearchResultView } from "@/components/Report/ResearchResultView";
import { listBacktests, readBacktest } from "@/lib/strategies/client";
import type { Backtest, BacktestLine } from "@/types/versions";

// The page's address carries the picked backtest, so the Backtest and Report panels show the same one and a link opens on it
const PICKED_PARAM = "backtest";

type BacktestVersionsProps = {
  strategyId: string;
  amount: number;
  show: "backtest" | "report";
  // The panel as the page drew it: the backtest the strategy shows when none is picked
  children: ReactNode;
};

const labelOf = ({ number, version, verdict, state }: BacktestLine) => {
  const outcome = state === "ready" ? verdict : state;
  return [`Backtest v${number}`, `rules v${version}`, outcome]
    .filter(Boolean)
    .join(" · ");
};

// Every backtest a strategy ran, each its own version, picked the same way as a version of the rules. Picking one shows it, and its report,
// as it was; nothing is run again and none is written over. With one backtest or none there is nothing to pick, so the panel is as it was.
export function BacktestVersions({
  strategyId,
  amount,
  show,
  children,
}: BacktestVersionsProps) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pickedId = params.get(PICKED_PARAM) ?? undefined;
  const [lines, setLines] = useState<BacktestLine[]>([]);
  const [picked, setPicked] = useState<Backtest>();

  useEffect(() => {
    listBacktests(strategyId)
      .then(({ backtests }) => setLines(backtests))
      // The picker is extra: the panel still shows the current backtest without it
      .catch(() => undefined);
  }, [strategyId]);

  useEffect(() => {
    if (!pickedId) return;
    readBacktest(strategyId, pickedId)
      .then(setPicked)
      // The panel keeps showing the current backtest when the picked one can't be read
      .catch(() => undefined);
  }, [strategyId, pickedId]);

  const pick = (id: string) => {
    const shown = lines.find(line => line.isShown);
    const next = new URLSearchParams(params.toString());
    if (id === shown?.id) next.delete(PICKED_PARAM);
    else next.set(PICKED_PARAM, id);
    const query = next.toString();
    // Not a navigation: the page is not drawn again, only the panels change
    window.history.replaceState(
      null,
      "",
      query ? `${pathname}?${query}` : pathname
    );
  };

  if (lines.length < 2) return children;

  const shownId = pickedId ?? lines.find(line => line.isShown)?.id;
  const current = lines.find(line => line.id === shownId);
  // Only the backtest that was read for the address, not one read for an earlier pick
  const result = picked?.id === pickedId ? picked?.result : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-ink-400 text-xs" htmlFor={`backtest-${show}`}>
          {show === "backtest" ? "Backtest" : "Report of"}
        </label>
        <select
          id={`backtest-${show}`}
          value={shownId}
          onChange={event => pick(event.target.value)}
          className="border-border bg-surface rounded-lg border px-2 py-1 text-sm"
        >
          {lines.map(line => (
            <option key={line.id} value={line.id}>
              {labelOf(line)}
            </option>
          ))}
        </select>
        {current?.notebookUrl && (
          <a
            href={current.notebookUrl}
            target="_blank"
            rel="noreferrer"
            className="text-ink-300 hover:text-ink-100 ml-auto inline-flex items-center gap-1 text-xs underline underline-offset-4"
          >
            <PiLinkSimple aria-hidden="true" />
            Its notebook
          </a>
        )}
      </div>
      {current && <TestedOn line={current} />}
      {!result && children}
      {result && show === "backtest" && (
        <ResearchResultView result={result} amount={amount} show="backtest" />
      )}
      {result && show === "report" && (
        <ReportSummary id={strategyId} result={result} amount={amount} />
      )}
    </div>
  );
}

// The rules and stocks the shown backtest was run on, so its numbers are read against what it tested
function TestedOn({ line }: { line: BacktestLine }) {
  if (!line.rules.length && !line.stocks.length) return null;
  return (
    <div className="text-ink-400 flex flex-col gap-1 text-xs leading-5">
      {line.stocks.length > 0 && <p>Stocks: {line.stocks.join(", ")}</p>}
      {line.rules.length > 0 && (
        <ul className="list-disc pl-4">
          {line.rules.map(rule => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
