"use client";

import { useState } from "react";
import { PiCaretDown, PiTrendDown, PiTrendUp } from "react-icons/pi";

import { AppLink } from "@/components/AppLink/AppLink";
import { Money } from "@/components/Money/Money";
import { PortfolioIcon } from "@/components/Portfolios/PortfolioIcon";
import { Sparkline } from "@/components/Sparkline/Sparkline";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { Card } from "@/components/ui/card";
import { ALLOCATION_FILLS } from "@/constants/cards";
import { TONE_TEXT_CLASSNAME } from "@/constants/tone";
import { formatDay } from "@/lib/dates";
import { formatCount, formatPercent } from "@/lib/format";
import type { ModelHoldings } from "@/lib/holdings/groups";
import { changeTone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { listItemHoverClassName } from "@/styles/interactive";

export function ModelHoldingsCard({
  model: { portfolio, index, value, rows },
  open,
}: {
  model: ModelHoldings;
  open: boolean;
}) {
  const fill = ALLOCATION_FILLS[index % ALLOCATION_FILLS.length];
  const gained = rows.reduce((sum, { gain }) => sum + gain, 0);
  const paid = rows.reduce((sum, { cost }) => sum + cost, 0);
  const rate = paid ? gained / paid : 0;
  const tone = changeTone(rate);
  const Trend = rate >= 0 ? PiTrendUp : PiTrendDown;
  const [isOpen, setIsOpen] = useState(open);

  return (
    <Card className="group/card relative overflow-hidden transition-shadow duration-200 hover:shadow-md">
      <span
        aria-hidden="true"
        className={cn("absolute inset-y-0 left-0 w-1", fill)}
      />
      {/* The name is a link and the rest of the row opens the list: two controls side by side, as a link inside a summary is not allowed */}
      <div className="flex items-center gap-3.5 pl-6">
        <PortfolioIcon
          name={portfolio.name}
          brief={portfolio.brief}
          className="size-11"
        />
        <div className="flex min-w-0 flex-col py-4">
          <AppLink
            route="portfolio"
            slug={portfolio.id}
            className="text-lg leading-6 font-medium hover:underline"
          >
            {portfolio.name}
          </AppLink>
          <span className="text-ink-400 text-sm">
            {formatCount(rows.length, "stock")} · created{" "}
            {formatDay(portfolio.createdAt)}
          </span>
        </div>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(wasOpen => !wasOpen)}
          className="hover:bg-hover-bg/40 focus-visible:outline-mark flex flex-1 items-center justify-end gap-3.5 self-stretch py-4 pr-5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4"
        >
          <span className="sr-only">Show the stocks in {portfolio.name}</span>
          <span className="hidden -space-x-2 sm:flex">
            {rows.slice(0, 4).map(({ symbol }) => (
              <StockAvatar
                key={symbol}
                symbol={symbol}
                className="ring-block-surface size-8 ring-2"
              />
            ))}
          </span>
          <Sparkline
            series={portfolio.series}
            className={cn("hidden lg:block", TONE_TEXT_CLASSNAME[tone])}
          />
          <span className="flex flex-col items-end gap-1">
            <Money value={value} className="text-lg leading-6" />
            <span
              className={cn(
                "inline-flex items-center gap-1 text-sm leading-4 font-medium tabular-nums",
                TONE_TEXT_CLASSNAME[tone]
              )}
            >
              <Trend aria-hidden="true" size={14} />
              {formatPercent(rate, { signed: true })}
            </span>
          </span>
          <PiCaretDown
            aria-hidden="true"
            className={cn(
              "text-ink-400 transition-transform",
              isOpen && "rotate-180"
            )}
          />
        </button>
      </div>
      {isOpen && (
        <ul className="px-2 pb-2">
          {rows.map(
            ({
              symbol,
              name,
              entryPrice,
              value: held,
              weight,
              gain,
              gainRate,
            }) => (
              <li key={symbol}>
                <AppLink
                  route="stock"
                  slug={symbol}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5",
                    listItemHoverClassName
                  )}
                >
                  <StockAvatar symbol={symbol} className="size-10" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{symbol}</span>
                    <span className="text-ink-400 truncate text-sm">
                      {name} · bought at <Money value={entryPrice} />
                    </span>
                  </span>
                  <span className="hidden w-44 items-center gap-2.5 md:flex">
                    <span className="bg-hover-bg h-2 flex-1 overflow-hidden rounded-full dark:bg-white/10">
                      <span
                        style={{ width: `${weight * 100}%` }}
                        className={cn(
                          "animate-grow-x block h-full origin-left rounded-full",
                          fill
                        )}
                      />
                    </span>
                    <span className="text-ink-400 w-11 text-right text-sm tabular-nums">
                      {formatPercent(weight)}
                    </span>
                  </span>
                  <span className="flex w-28 flex-col items-end">
                    <Money value={held} />
                    <span
                      className={cn(
                        "text-sm tabular-nums",
                        TONE_TEXT_CLASSNAME[changeTone(gain)]
                      )}
                    >
                      <Money value={gain} signed /> ·{" "}
                      {formatPercent(gainRate, { signed: true })}
                    </span>
                  </span>
                </AppLink>
              </li>
            )
          )}
        </ul>
      )}
    </Card>
  );
}
