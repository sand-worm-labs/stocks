import type { ISeriesApi, UTCTimestamp } from "lightweight-charts";

import {
  FUND_MS,
  toPlottedValue,
  type View,
  withAlpha,
} from "@/lib/charts/trading";

export type Fund = {
  series: ISeriesApi<"Line">;
  color: string;
  progress: number;
  wanted: boolean;
  frame?: number;
};

export function drawFund(
  fund: Fund,
  values: number[] | undefined,
  times: UTCTimestamp[],
  view: View,
  base: number
) {
  const shown = Math.round(fund.progress * times.length);
  fund.series.setData(
    times.slice(0, shown).map((time, i) => ({
      time,
      value: toPlottedValue(values?.[i] ?? base, base, view),
    }))
  );
  fund.series.applyOptions({
    color: withAlpha(fund.color, Math.min(1, fund.progress * 1.8)),
  });
}

type Slide = {
  // Jump to the end instead of moving there
  instant: boolean;
  // Draw the line as far along as it is now
  render: () => void;
  onTick: () => void;
  onDone: () => void;
};

// Draws a fund's line in (to 1) or out (to 0), easing from where it is now, and stops one that is already moving
export function slideFundLine(
  fund: Fund,
  to: 0 | 1,
  { instant, render, onTick, onDone }: Slide
) {
  if (fund.frame) cancelAnimationFrame(fund.frame);

  const finish = () => {
    fund.frame = undefined;
    onDone();
  };

  if (instant) {
    fund.progress = to;
    render();
    return finish();
  }

  const from = fund.progress;
  const started = performance.now();
  const tick = (now: number) => {
    const elapsed = Math.min((now - started) / FUND_MS, 1);
    fund.progress = from + (to - from) * (1 - (1 - elapsed) ** 3);
    render();
    onTick();
    if (elapsed < 1) fund.frame = requestAnimationFrame(tick);
    else finish();
  };
  fund.frame = requestAnimationFrame(tick);
}
