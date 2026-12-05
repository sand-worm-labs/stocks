import Link from "next/link";

import { AppLink } from "@/components/AppLink/AppLink";
import { buttonVariants } from "@/components/Button/Button";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { Card } from "@/components/ui/card";
import { routeHref } from "@/config/routes";
import { TONE_DOT_CLASSNAME } from "@/constants/tone";
import { cn } from "@/lib/utils";
import { listItemHoverClassName } from "@/styles/interactive";
import type { IdeaCoverage } from "@/types/coverage";

// Shown with the rules, before anything is locked: what the idea asked for that can't be bought on Base, and what would be tested instead. The
// person decides here, with the facts, instead of finding out from the results that the stocks they named were never tested.
export function CoverageNotice({
  coverage,
  brief,
}: {
  coverage?: IdeaCoverage;
  brief: string;
}) {
  if (!coverage?.headline) return null;

  const isMissing = coverage.couldntMatch.length > 0;
  // With no stocks there is nothing to go ahead with, so changing the idea is the only way on
  const isEmpty =
    coverage.tests.length === 0 && coverage.basis !== "unavailable";
  // The stocks tested are shown whenever the notice is about what is missing, whether nothing matched or the stock is listed but has no pool
  const hasChoice = isMissing || (coverage.listedOnly?.length ?? 0) > 0;
  const changeIdea = `${routeHref("brief") ?? "/strategies/new/brief"}?idea=${encodeURIComponent(brief)}`;

  return (
    <Card
      role="note"
      aria-label="What will be tested"
      className="flex flex-col gap-3 p-4 md:p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-[15px] font-medium">
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 flex-none rounded-full",
              TONE_DOT_CLASSNAME[isMissing || isEmpty ? "warning" : "info"]
            )}
          />
          {coverage.headline}
        </h2>
        <p className="text-ink-400 text-sm leading-6">{coverage.detail}</p>
      </div>

      <StockChips
        label="Listed on Base, no pool to trade in yet"
        stocks={(coverage.listedOnly ?? []).map(symbol => ({ symbol }))}
      />
      {hasChoice && (
        <StockChips
          label="Stocks that would be tested"
          stocks={coverage.tests}
        />
      )}

      {(isMissing || isEmpty) && (
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={changeIdea}
            className={buttonVariants({ intent: "outline", size: "compact" })}
          >
            Change the idea
          </Link>
          {!isEmpty && (
            <span className="text-ink-400 text-xs">
              Or confirm the rules to go ahead with these stocks.
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

// The stocks the notice names, each with its logo, so they can be told apart at a glance instead of read out of the sentence
function StockChips({
  label,
  stocks,
}: {
  label: string;
  stocks: { symbol: string; name?: string }[];
}) {
  if (stocks.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {/* The list is named by the same words, so they are read out once */}
      <p aria-hidden="true" className="text-ink-400 text-xs font-medium">
        {label}
      </p>
      <ul aria-label={label} className="flex flex-wrap gap-2">
        {stocks.map(({ symbol, name }) => (
          <li
            key={symbol}
            title={name}
            className="border-border dark:border-border-tertiary rounded-full border text-xs"
          >
            <AppLink
              route="stock"
              slug={symbol}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1",
                listItemHoverClassName
              )}
            >
              <StockAvatar symbol={symbol} className="size-4 text-[9px]" />
              {symbol}
            </AppLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A line for the pages after the rules are locked, so the results are never read as a test of what isn't on Base
export function CoverageStrip({ coverage }: { coverage?: IdeaCoverage }) {
  if (!coverage?.couldntMatch.length) return null;

  return (
    <p
      role="note"
      className="border-border-secondary dark:border-border-tertiary text-ink-400 rounded-xl border px-4 py-2.5 text-sm leading-6"
    >
      <span className="text-ink-100 font-medium">
        Tested on {coverage.tests.map(({ symbol }) => symbol).join(", ")}.
      </span>{" "}
      Not tested: {coverage.couldntMatch.join(", ")}, which{" "}
      {coverage.couldntMatch.length === 1 ? "isn't" : "aren't"} on Base yet.
    </p>
  );
}
