"use client";

import { useMeasures } from "@/hooks/use-measures";

import { WarningList } from "./WarningList";

// The warnings on their own, for a moment such as buying, where the measures aren't shown
export function StockWarnings({ symbols }: { symbols: string[] }) {
  const { measures, hasFailed } = useMeasures(symbols);

  if (hasFailed)
    return (
      <p className="text-ink-400 text-xs">
        Warnings about these companies couldn&apos;t be read just now.
      </p>
    );
  if (!measures) return null;
  return <WarningList stocks={measures.stocks} />;
}
