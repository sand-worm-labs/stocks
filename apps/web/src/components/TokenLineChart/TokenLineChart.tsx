"use client";

import {
  ColorType,
  createChart,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

import { ChartLoader } from "@/components/Charts/ChartLoader";
import { CHART_COLORS } from "@/constants/chart";
import { readCssVar } from "@/lib/charts/css-var";
import { cn } from "@/lib/utils";

type TokenLineChartProps = {
  // Oldest first, evenly spaced, the last of them now
  series: number[];
  stepSeconds: number;
  tone: "positive" | "negative";
  label: string;
  className?: string;
};

function toPoints(series: number[], stepSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  return series.map((value, index) => {
    const stepsAgo = series.length - 1 - index;
    // The chart library takes seconds as its own branded number type
    return { time: (now - stepsAgo * stepSeconds) as UTCTimestamp, value };
  });
}

export function TokenLineChart({
  series,
  stepSeconds,
  tone,
  label,
  className,
}: TokenLineChartProps) {
  const container = useRef<HTMLDivElement>(null);
  const [isDrawn, setIsDrawn] = useState(false);
  // The chart paints with the theme's colours as they are when it is drawn, so a change of theme draws it again
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!container.current) return;

    const chart = createChart(container.current, {
      autoSize: true,
      handleScroll: false,
      handleScale: false,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: readCssVar("--ink-400"),
        fontFamily: "inherit",
        attributionLogo: true,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: `hsl(${readCssVar("--border-secondary")})` },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const line = chart.addSeries(LineSeries, {
      color: CHART_COLORS[tone],
      lineWidth: 2,
      priceLineVisible: false,
    });
    line.setData(toPoints(series, stepSeconds));
    chart.timeScale().fitContent();
    setIsDrawn(true);

    return () => chart.remove();
  }, [series, stepSeconds, tone, resolvedTheme]);

  return (
    <div className={cn("relative h-72 w-full", className)}>
      <div
        ref={container}
        role="img"
        aria-label={label}
        className="size-full"
      />
      <ChartLoader visible={!isDrawn} />
    </div>
  );
}
