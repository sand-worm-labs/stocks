import { PiArrowCounterClockwise, PiNotebook } from "react-icons/pi";

import { buttonVariants } from "@/components/Button/Button";
import { PublicNotebookLink } from "@/components/Notebook/PublicNotebookLink";
import { cn } from "@/lib/utils";
import type { VersionItemProps } from "@/types/versions";

// One card of a version, the same for rules, backtests and reports: what it is, what it was run on, what it found and its notebooks
export function VersionItem({
  label,
  isCurrent,
  day,
  status,
  stocks,
  rules,
  changes,
  findings,
  links,
  move,
}: VersionItemProps) {
  return (
    <li
      aria-current={isCurrent ? "true" : undefined}
      className={cn(
        "border-border-secondary dark:border-border-tertiary flex flex-col gap-3 rounded-[14px] border p-4",
        isCurrent && "border-primary dark:border-primary"
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-medium">{label}</span>
        {isCurrent && (
          <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[11px] font-medium">
            Current
          </span>
        )}
        <span className="text-ink-400 text-xs">{day}</span>
        <span className="text-ink-400 ml-auto text-xs">{status}</span>
      </div>

      {changes && <p className="text-ink-300 text-sm">{changes}</p>}

      <p className="text-sm">
        <span className="text-ink-400">Stocks: </span>
        {stocks.join(", ") || "none"}
      </p>
      {rules.length > 0 && (
        <p className="text-ink-400 text-xs leading-5">{rules.join(" · ")}</p>
      )}

      {findings?.headline && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            {findings.verdict && `${findings.verdict}: `}
            {findings.headline}
          </p>
          {findings.metrics && (
            <dl className="flex flex-wrap gap-x-4 gap-y-1">
              {findings.metrics.map(metric => (
                <div key={metric.label} className="flex gap-1.5 text-xs">
                  <dt className="text-ink-400">{metric.label}</dt>
                  <dd className="font-medium tabular-nums">{metric.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {links.map(link => (
          <PublicNotebookLink
            key={link.label}
            url={link.url}
            className="text-ink-300 hover:text-ink-100 inline-flex items-center gap-1 text-xs underline underline-offset-4"
          >
            <PiNotebook aria-hidden="true" />
            {link.label}
          </PublicNotebookLink>
        ))}
        {move && (
          <button
            type="button"
            disabled={move.isBusy}
            onClick={move.onMove}
            className={cn(
              buttonVariants({ intent: "outline", size: "compact" }),
              "ml-auto"
            )}
          >
            <PiArrowCounterClockwise aria-hidden="true" />
            {move.label}
          </button>
        )}
      </div>
    </li>
  );
}
