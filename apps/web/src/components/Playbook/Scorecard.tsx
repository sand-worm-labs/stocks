"use client";

import { useState } from "react";

import { useMeasures } from "@/hooks/use-measures";
import { PARTS } from "@/lib/playbook/parts";
import type { ScorePart, ScoreWeights } from "@/types/playbook";

import { ScoreRow } from "./ScoreRow";
import { WarningList } from "./WarningList";
import { WeightPicker } from "./WeightPicker";

const ALL_PARTS = PARTS.map(({ part }) => part);

type ScorecardProps = {
  symbols: string[];
  // Given by a screen that keeps what counts itself, as the backtest does for a ranking by the scorecard
  weights?: Partial<ScoreWeights>;
  onWeight?: (part: ScorePart, weight: number) => void;
  parts?: ScorePart[];
};

// Each stock marked out of 100, what the marks were read from and anything to be wary of: something to weigh a choice by, never a forecast
export function Scorecard({
  symbols,
  weights,
  onWeight,
  parts = ALL_PARTS,
}: ScorecardProps) {
  const [own, setOwn] = useState<Partial<ScoreWeights>>({});
  const { measures, hasFailed } = useMeasures(symbols, weights ?? own);

  if (hasFailed)
    return (
      <p className="text-ink-400 text-xs">
        How these stocks score couldn&apos;t be read just now.
      </p>
    );
  if (!measures)
    return (
      <p role="status" className="text-ink-400 text-xs">
        Reading their prices, filings and news…
      </p>
    );

  const warning = measures.together?.warning;
  const choose =
    onWeight ??
    ((part: ScorePart, weight: number) => setOwn({ ...own, [part]: weight }));

  return (
    <div className="flex flex-col gap-2">
      <WeightPicker
        weights={measures.weights}
        parts={parts}
        onChange={choose}
      />
      <ul aria-label="Scorecard" className="flex flex-col gap-2">
        {measures.stocks.map(stock => (
          <ScoreRow
            key={stock.symbol}
            stock={stock}
            weights={measures.weights}
          />
        ))}
      </ul>
      {warning && (
        <p className="text-xs text-amber-700 dark:text-amber-400">{warning}</p>
      )}
      <WarningList stocks={measures.stocks} />
      <p className="text-ink-400 text-xs">
        Marks come from past daily prices, SEC filings and recent headlines.
        They describe what has happened, not what comes next.
      </p>
    </div>
  );
}
