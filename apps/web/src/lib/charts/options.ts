import {
  type ChartOptions,
  ColorType,
  CrosshairMode,
  type DeepPartial,
  LineStyle,
  TickMarkType,
  type Time,
} from "lightweight-charts";

import { formatDay, formatTime } from "@/lib/dates";

import { readCssVar } from "./css-var";
import type { ACCENT } from "./trading";
import { toIsoTime } from "./trading";

type Accent = (typeof ACCENT)["light"];

// How the strategy's chart looks: no frame, dashed grid, a crosshair in the strategy's own colour and the page's own text
export function buildTradingChartOptions(
  isDark: boolean,
  accent: Accent,
  formatPrice: (price: number) => string
) {
  const options: DeepPartial<ChartOptions> = {
    autoSize: true,
    handleScroll: false,
    handleScale: false,
    layout: {
      background: { type: ColorType.Solid, color: "transparent" },
      textColor: readCssVar("--ink-400"),
      fontFamily: "inherit",
      fontSize: 11,
      attributionLogo: true,
    },
    grid: {
      vertLines: { visible: false },
      horzLines: {
        color: isDark ? "rgba(255,255,255,0.07)" : "rgba(15,23,42,0.07)",
        style: LineStyle.Dashed,
      },
    },
    rightPriceScale: {
      borderVisible: false,
      scaleMargins: { top: 0.12, bottom: 0.1 },
    },
    timeScale: {
      borderVisible: false,
      timeVisible: true,
      secondsVisible: false,
      fixLeftEdge: true,
      fixRightEdge: true,
      tickMarkFormatter: (time: Time, type: TickMarkType) =>
        type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds
          ? formatTime(toIsoTime(time))
          : formatDay(toIsoTime(time)),
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: {
        color: accent.line,
        style: LineStyle.Dashed,
        width: 1,
        labelBackgroundColor: accent.label,
      },
      horzLine: { visible: false, labelVisible: false },
    },
    localization: {
      priceFormatter: formatPrice,
      timeFormatter: (time: Time) =>
        `${formatDay(toIsoTime(time))}, ${formatTime(toIsoTime(time))}`,
    },
  };
  return options;
}
