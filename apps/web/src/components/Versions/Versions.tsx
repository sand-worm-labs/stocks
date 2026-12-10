"use client";

import type { ReactNode } from "react";
import { PiLinkSimple } from "react-icons/pi";

import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";
import { ReportSummary } from "@/components/Report/ReportSummary";
import { ResearchResultView } from "@/components/Report/ResearchResultView";
import { useRuleVersions, useRunVersions } from "@/hooks/use-versions";
import {
  toRuleItem,
  toRunItem,
  VERSION_WORDS,
  type VersionKind,
} from "@/lib/versions/items";

import { VersionItem } from "./VersionItem";
import { VersionsShell } from "./VersionsShell";

type VersionsProps =
  // A strategy that trades keeps the rules it was bought with, so its versions are only read
  | { strategyId: string; kind: "rules"; isTrading: boolean }
  | {
      strategyId: string;
      kind: "backtest" | "report";
      amount: number;
      // The panel as the page drew it: the backtest the strategy shows when none is picked
      children: ReactNode;
    };

// Every version of a strategy's rules, backtests or reports, drawn the one way: which one is shown, a list of every one, and a card for
// each with what it was run on and what it found. Nothing of any version is written over or deleted. A backtest or report that is picked
// is shown in place of the current one, as it was; going back to a version of the rules makes it the current one again.
export function Versions(props: VersionsProps) {
  const { strategyId, kind } = props;
  const isRules = kind === "rules";
  const rules = useRuleVersions(strategyId, isRules);
  const runs = useRunVersions(strategyId, !isRules);
  const words = VERSION_WORDS[kind];

  if (props.kind === "rules") {
    const { kept, isBusy, goTo } = rules;
    if (!kept?.versions.length) return null;
    return (
      <VersionsShell
        title={`${words.title} ${kept.current}`}
        count={kept.versions.length}
        note={words.note}
        aside={kept.sources && <SourcesLink url={kept.sources} />}
      >
        {kept.versions.map(card => (
          <VersionItem
            key={card.version}
            {...toRuleItem(card, props.isTrading, {
              label: words.move,
              isBusy,
              onMove: () => void goTo(card.version),
            })}
          />
        ))}
      </VersionsShell>
    );
  }

  const { lines, shownId, result, pick } = runs;
  // With one backtest or none there is nothing to choose, so the panel is as the page drew it
  if (lines.length < 2) return props.children;
  const shown = lines.find(line => line.id === shownId);

  return (
    <div className="flex flex-col gap-3">
      <VersionsShell
        title={`${words.title} v${shown?.number ?? lines.length}`}
        count={lines.length}
        note={words.note}
      >
        {lines.map(line => (
          <VersionItem
            key={line.id}
            {...toRunItem(line, line.id === shownId, {
              label: words.move,
              isBusy: false,
              onMove: () => pick(line.id),
            })}
          />
        ))}
      </VersionsShell>
      <RunShown
        kind={props.kind}
        strategyId={strategyId}
        amount={props.amount}
        result={result}
      >
        {props.children}
      </RunShown>
    </div>
  );
}

// The backtest or report that was picked, or the page's own when none was
function RunShown({
  kind,
  strategyId,
  amount,
  result,
  children,
}: {
  kind: Exclude<VersionKind, "rules">;
  strategyId: string;
  amount: number;
  result: ReturnType<typeof useRunVersions>["result"];
  children: ReactNode;
}) {
  if (!result) return children;
  if (kind === "backtest")
    return (
      <ResearchResultView result={result} amount={amount} show="backtest" />
    );
  return <ReportSummary id={strategyId} result={result} amount={amount} />;
}

function SourcesLink({ url }: { url: string }) {
  return (
    <PublicNotebookLink
      url={url}
      className="text-ink-300 hover:text-ink-100 inline-flex items-center gap-1 text-xs underline underline-offset-4"
    >
      <PiLinkSimple aria-hidden="true" />
      All sources
    </PublicNotebookLink>
  );
}
