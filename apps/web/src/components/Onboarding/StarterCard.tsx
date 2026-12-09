"use client";

import Link from "next/link";

import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { CARD_SURFACE, CARD_TINTS } from "@/constants/cards";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Starter } from "@/types/onboarding";

import { StarterChart } from "./StarterChart";

type StarterCardProps = {
  starter: Starter;
  index: number;
  className?: string;
} & (
  | { selected: boolean; onSelect: () => void; href?: never }
  | { href: string; selected?: never; onSelect?: never }
);

export function StarterCard({
  starter,
  index,
  className,
  selected,
  onSelect,
  href,
}: StarterCardProps) {
  const { title, oneYearReturn, series, symbols } = starter;
  const logos = symbols.slice(0, 5);
  const last = logos.length - 1;

  const face = (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-5 pt-5 md:px-6 md:pt-6">
        <span className="text-3xl leading-none font-normal text-emerald-700 tabular-nums md:text-4xl dark:text-emerald-400">
          {formatPercent(oneYearReturn, { signed: true })}
        </span>
        <span className="text-ink-400 text-sm">1 year return</span>
      </div>
      <div className="text-ink-300 mt-3 h-[120px] w-full">
        <StarterChart series={series} />
      </div>
      <div className="flex flex-1 items-center justify-center gap-2 px-4 md:gap-3">
        {logos.map((symbol, i) => {
          const edge = logos.length > 2 && (i === 0 || i === last);
          return (
            <span
              key={symbol}
              className={cn(
                "rounded-full shadow-[0_8px_24px_-8px_rgba(24,39,75,0.35)]",
                edge ? "opacity-75 blur-[0.5px]" : ""
              )}
            >
              <StockAvatar
                symbol={symbol}
                className={edge ? "size-9 md:size-12" : "size-12 md:size-16"}
              />
            </span>
          );
        })}
      </div>
      <h3 className="px-5 pb-5 text-2xl leading-7 font-normal md:px-6 md:pb-6">
        {title}
      </h3>
    </>
  );
  const style = { "--index": index } as React.CSSProperties;
  const classes = cn(
    CARD_SURFACE,
    CARD_TINTS[index % CARD_TINTS.length],
    "h-[24rem] md:h-[26rem]",
    selected &&
      "ring-ink-100 ring-2 ring-offset-2 ring-offset-transparent dark:ring-white",
    className
  );

  return href ? (
    <Link href={href} style={style} className={classes}>
      {face}
    </Link>
  ) : (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={style}
      className={classes}
    >
      {face}
    </button>
  );
}
