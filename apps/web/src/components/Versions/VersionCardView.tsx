import { PiArrowCounterClockwise, PiNotebook } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { cn } from "@/lib/utils";
import {
  canGoTo,
  describeBacktest,
  describeChanges,
  formatVersionDay,
} from "@/lib/versions/describe";
import type { VersionCard } from "@/types/versions";

type VersionCardViewProps = {
  card: VersionCard;
  isTrading: boolean;
  isBusy: boolean;
  onGoTo: (version: number) => void;
};

const NOTEBOOK_LINKS = [
  ["research", "Research"],
  ["backtest", "Backtest"],
  ["report", "Report"],
] as const;

// One version of a strategy: its stocks and rules, what changed from the one before, what its backtest found and its notebooks
export function VersionCardView({
  card,
  isTrading,
  isBusy,
  onGoTo,
}: VersionCardViewProps) {
  const changes = describeChanges(card);
  const links = NOTEBOOK_LINKS.flatMap(([kind, label]) => {
    const url = card.notebooks[kind];
    return url ? [{ kind, label, url }] : [];
  });

  return (
    <li
      aria-current={card.isCurrent ? "true" : undefined}
      className={cn(
        "border-border-secondary dark:border-border-tertiary flex flex-col gap-3 rounded-[14px] border p-4",
        card.isCurrent && "border-primary dark:border-primary"
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-medium">v{card.version}</span>
        {card.isCurrent && (
          <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[11px] font-medium">
            Current
          </span>
        )}
        <span className="text-ink-400 text-xs">
          {formatVersionDay(card.createdAt)}
        </span>
        <span className="text-ink-400 ml-auto text-xs">
          {describeBacktest(card.backtest)}
          {card.hasReport && " · Report"}
        </span>
      </div>

      {changes && <p className="text-ink-300 text-sm">{changes}</p>}

      <p className="text-sm">
        <span className="text-ink-400">Stocks: </span>
        {card.stocks.join(", ") || "none"}
      </p>
      {card.rules.length > 0 && (
        <p className="text-ink-400 text-xs leading-5">
          {card.rules.join(" · ")}
        </p>
      )}

      {card.findings && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            {card.findings.verdict && `${card.findings.verdict}: `}
            {card.findings.headline}
          </p>
          <dl className="flex flex-wrap gap-x-4 gap-y-1">
            {card.findings.metrics.map(({ label, value }) => (
              <div key={label} className="flex gap-1.5 text-xs">
                <dt className="text-ink-400">{label}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {links.map(({ kind, label, url }) => (
          <a
            key={kind}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="text-ink-300 hover:text-ink-100 inline-flex items-center gap-1 text-xs underline underline-offset-4"
          >
            <PiNotebook aria-hidden="true" />
            {label}
          </a>
        ))}
        {canGoTo(card, isTrading) && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onGoTo(card.version)}
            className={cn(
              buttonVariants({ intent: "outline", size: "compact" }),
              "ml-auto"
            )}
          >
            <PiArrowCounterClockwise aria-hidden="true" />
            Use this version
          </button>
        )}
      </div>
    </li>
  );
}
