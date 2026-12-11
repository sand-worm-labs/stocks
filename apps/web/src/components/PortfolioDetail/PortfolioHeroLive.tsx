"use client";

import { CountUp } from "@/components/Home/CountUp";
import { ProfitLine } from "@/components/Money/ProfitLine";
import { useLivePortfolios } from "@/components/Portfolios/useLivePortfolios";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { UsdcMark } from "@/components/UsdcMark/UsdcMark";
import { TONE_TEXT_CLASSNAME } from "@/constants/tone";
import { formatPercent } from "@/lib/format";
import { computeProfit, sumDeposited } from "@/lib/money/performance";
import { computePortfolioValue } from "@/lib/portfolios/portfolio";
import { changeTone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import type { Portfolio } from "@/types/portfolios";

// Two to a row where there is no room for all four, with a divider before each one that has a neighbour on its left
const STAT =
  "border-border-secondary dark:border-border-tertiary flex flex-col gap-0.5 border-l px-4 odd:border-l-0 odd:pl-0 @lg:flex-1 @lg:odd:border-l @lg:odd:pl-4 @lg:first:border-l-0 @lg:first:pl-0";
const STAT_VALUE = "flex items-center gap-1.5 text-lg leading-6";

type PortfolioHeroLiveProps = {
  portfolio: Portfolio;
  addresses: Record<string, string>;
};

export function PortfolioHeroLive({
  portfolio,
  addresses,
}: PortfolioHeroLiveProps) {
  const [live] = useLivePortfolios([portfolio], addresses);
  const now = live ?? portfolio;
  const value = computePortfolioValue(now) ?? 0;
  const gained = computeProfit(now);
  const best = now.holdings
    .map(({ symbol, value: held, cost }) => ({
      symbol,
      rate: cost ? held / cost - 1 : 0,
    }))
    .sort((first, second) => second.rate - first.rate)[0];

  const stats = [
    { label: "Invested", amount: sumDeposited(now) },
    { label: "In stocks", amount: value - now.cash },
    { label: "Cash ready", amount: now.cash },
  ];

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-ink-400 text-sm">Value</span>
        <span className="flex items-center gap-3 text-[48px] leading-[52px] font-normal tracking-tight">
          <UsdcMark className="size-9 flex-none" />
          <CountUp value={value} />
        </span>
        <ProfitLine profit={gained} put={sumDeposited(now)} className="mt-1" />
      </div>

      <dl className="border-border-secondary dark:border-border-tertiary grid grid-cols-2 gap-y-3 border-y py-3 @lg:flex">
        {stats.map(({ label, amount }) => (
          <div key={label} className={STAT}>
            <dt className="text-ink-400 text-xs">{label}</dt>
            <dd className={STAT_VALUE}>
              <UsdcMark className="size-4" />
              <CountUp value={amount} />
            </dd>
          </div>
        ))}
        {best && (
          <div className={STAT}>
            <dt className="text-ink-400 text-xs">Best stock</dt>
            <dd className={STAT_VALUE}>
              <StockAvatar symbol={best.symbol} className="size-5 text-[9px]" />
              {best.symbol}
              <span
                className={cn(
                  "text-sm tabular-nums",
                  TONE_TEXT_CLASSNAME[changeTone(best.rate)]
                )}
              >
                {formatPercent(best.rate, { signed: true })}
              </span>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
