import { PiTrendDown, PiTrendUp } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";
import { Money } from "@/components/Money/Money";
import { PortfolioIcon } from "@/components/Portfolios/PortfolioIcon";
import { TONE_TEXT_CLASSNAME } from "@/constants/tone";
import { formatDay } from "@/lib/dates";
import { formatPercent } from "@/lib/format";
import type { listExposure } from "@/lib/portfolios/portfolio";
import { changeTone } from "@/lib/tone";
import { cn } from "@/lib/utils";

type Exposure = ReturnType<typeof listExposure>[number];

// One strategy that holds the stock: what the stock is worth in it, how it has done, and how much of the strategy it is
export function ExposureItem({
  portfolio,
  value,
  weight,
  gain,
  gainRate,
}: Exposure) {
  const tone = changeTone(gain);
  const Trend = gain >= 0 ? PiTrendUp : PiTrendDown;

  return (
    <AppLink
      route="portfolio"
      slug={portfolio.id}
      className="border-border-secondary dark:border-border-tertiary hover:bg-hover-bg dark:hover:bg-sidebar-hover flex h-full flex-col gap-4 rounded-2xl border p-4 transition-colors"
    >
      <span className="flex items-center gap-3">
        <PortfolioIcon
          name={portfolio.name}
          brief={portfolio.brief}
          className="size-10"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{portfolio.name}</span>
          {portfolio.startedAt && (
            <span className="text-ink-400 text-xs">
              Since {formatDay(portfolio.startedAt)}
            </span>
          )}
        </span>
      </span>

      <span className="flex items-end justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-ink-400 text-xs">This stock is worth</span>
          <Money value={value} unit className="text-xl leading-7" />
        </span>
        <span
          className={cn(
            "flex flex-col items-end gap-0.5",
            TONE_TEXT_CLASSNAME[tone]
          )}
        >
          <span className="inline-flex items-center gap-1 text-sm font-medium tabular-nums">
            <Trend aria-hidden="true" size={14} />
            {formatPercent(gainRate, { signed: true })}
          </span>
          <Money value={gain} signed className="text-xs" />
        </span>
      </span>

      <span className="flex flex-col gap-1.5">
        <span
          aria-hidden="true"
          className="bg-hover-bg h-1.5 overflow-hidden rounded-full dark:bg-white/10"
        >
          <span
            className="bg-brand block h-full rounded-full"
            style={{ width: `${Math.min(Math.max(weight, 0), 1) * 100}%` }}
          />
        </span>
        <span className="text-ink-400 text-xs tabular-nums">
          {formatPercent(weight)} of this strategy
        </span>
      </span>
    </AppLink>
  );
}
