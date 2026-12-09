"use client";

import { useState } from "react";

import { buttonVariants } from "@/components/Button/Button";
import { Money } from "@/components/Money/Money";
import { StockAvatar } from "@/components/StockAvatar/StockAvatar";
import { Card, CardRow } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchField } from "@/components/ui/search-field";
import { MAX_BASKET_STOCKS, STOCKS_SHOWN_AT_ONCE } from "@/constants/baskets";
import { withAdded } from "@/lib/baskets/form";
import { cn } from "@/lib/utils";
import { textLinkHitClassName } from "@/styles/interactive";
import type { PickableStock } from "@/types/baskets";
import type { StockCategory } from "@/types/markets";

import { PasteTickers } from "./PasteTickers";

type StockChooserProps = {
  // Most liquid first
  stocks: PickableStock[];
  categories: StockCategory[];
  chosen: string[];
  onChange: (symbols: string[]) => void;
};

export function StockChooser({
  stocks,
  categories,
  chosen,
  onChange,
}: StockChooserProps) {
  const [query, setQuery] = useState("");
  const [shownCount, setShownCount] = useState(STOCKS_SHOWN_AT_ONCE);

  const needle = query.trim().toLowerCase();
  const matches = stocks.filter(({ symbol, name }) =>
    `${symbol} ${name}`.toLowerCase().includes(needle)
  );
  const isChosen = new Set(chosen);
  const isFull = chosen.length >= MAX_BASKET_STOCKS;

  const add = (symbols: string[]) => onChange(withAdded(chosen, symbols));
  const remove = (symbols: string[]) => {
    const gone = new Set(symbols);
    onChange(chosen.filter(symbol => !gone.has(symbol)));
  };

  return (
    <div className="flex flex-col gap-3">
      <SearchField
        value={query}
        onChange={setQuery}
        appearance="card"
        label="Search stocks"
        placeholder={`Search ${stocks.length} stocks you can buy on Base`}
      />
      {categories.length > 0 && (
        <div
          role="group"
          aria-label="Categories"
          className="flex flex-wrap gap-2"
        >
          {categories.map(({ id, label, symbols }) => {
            const isWhole = symbols.every(symbol => isChosen.has(symbol));
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isWhole}
                onClick={() => (isWhole ? remove(symbols) : add(symbols))}
                className="border-hover-border text-ink-400 hover:text-ink-100 aria-pressed:bg-primary aria-pressed:text-primary-foreground rounded-full border px-3 py-1 text-xs font-medium transition-colors"
              >
                {label} · {symbols.length}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PasteTickers stocks={stocks} onAdd={add} />
        <button
          type="button"
          disabled={isFull || !matches.length}
          onClick={() => add(matches.map(({ symbol }) => symbol))}
          className={buttonVariants({
            intent: "outline",
            size: "compact",
            className: "disabled:opacity-50",
          })}
        >
          {matches.length > MAX_BASKET_STOCKS
            ? `Add the ${MAX_BASKET_STOCKS} most liquid`
            : `Add all ${matches.length}`}
        </button>
      </div>

      {!matches.length ? (
        <p className="text-ink-400 py-6 text-center text-sm">
          No stocks matching &quot;{query.trim()}&quot;
        </p>
      ) : (
        <Card className="overflow-hidden">
          {matches.slice(0, shownCount).map(({ symbol, name, liquidity }) => (
            <CardRow key={symbol}>
              <label className="hover:bg-hover-bg flex cursor-pointer items-center gap-3 p-3">
                <StockAvatar symbol={symbol} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{name}</span>
                  <span className="text-ink-400 text-xs">{symbol}</span>
                </span>
                <span className="text-ink-400 text-xs">
                  <Money value={liquidity} compact /> liq.
                </span>
                <Checkbox
                  checked={isChosen.has(symbol)}
                  disabled={isFull && !isChosen.has(symbol)}
                  onChange={() =>
                    isChosen.has(symbol) ? remove([symbol]) : add([symbol])
                  }
                  aria-label={`Pick ${name}`}
                />
              </label>
            </CardRow>
          ))}
        </Card>
      )}
      {matches.length > shownCount && (
        <button
          type="button"
          onClick={() => setShownCount(count => count + STOCKS_SHOWN_AT_ONCE)}
          className={cn(
            "text-link self-center text-sm font-medium",
            textLinkHitClassName
          )}
        >
          Show more ({matches.length - shownCount} left)
        </button>
      )}
    </div>
  );
}
