"use client";

import {
  AreaSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  LineSeries,
  LineStyle,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PiChartLineDuotone } from "react-icons/pi";

import { ChartLoader } from "@/components/Charts/ChartLoader";
import {
  drawFund,
  type Fund,
  slideFundLine,
} from "@/components/Charts/fund-line";
import { TradingChartLegend } from "@/components/Charts/TradingChartLegend";
import {
  EndDot,
  FloatingTooltip,
  type Tip,
} from "@/components/Charts/TradingChartOverlays";
import { useComparedFunds } from "@/hooks/use-compared-funds";
import { useInView } from "@/hooks/use-in-view";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import type { BenchmarkLine } from "@/lib/benchmarks/compare";
import { buildTradingChartOptions } from "@/lib/charts/options";
import { buildTooltip, type ComparedFund } from "@/lib/charts/tooltip";
import {
  ACCENT,
  findMarkerTimes,
  getFormats,
  LINE_COLORS,
  ownLine,
  REVEAL_MS,
  toRisingTimes,
  type View,
  withAlpha,
} from "@/lib/charts/trading";
import { changeOver, type ValuePoint } from "@/lib/money/performance";
import type { ChartEvent } from "@/lib/portfolios/chart";

const HEIGHT = 280;

type TradingChartProps = {
  points: ValuePoint[];
  lines: BenchmarkLine[];
  label: string;
  name?: string;
  events?: ChartEvent[];
};

export function TradingChart({
  points,
  lines,
  label,
  name = "Strategy",
  events = [],
}: TradingChartProps) {
  const { resolvedTheme } = useTheme();
  const reduced = usePrefersReducedMotion();
  const [frame, inView] = useInView<HTMLDivElement>();
  const canvas = useRef<HTMLDivElement>(null);
  const { picked, chips, toggle } = useComparedFunds(lines.map(({ id }) => id));
  const [view, setView] = useState<View>("value");
  const [tip, setTip] = useState<Tip>();
  const [dot, setDot] = useState<{ x: number; y: number }>();
  const [wiped, setWiped] = useState(false);
  const [landed, setLanded] = useState(false);

  const times = useMemo(
    () => toRisingTimes(points.map(({ time }) => time)),
    [points]
  );

  const chart = useRef<IChartApi>(undefined);
  const area = useRef<ISeriesApi<"Area">>(undefined);
  const funds = useRef(new Map<string, Fund>());
  // Set when the chart has just been made, so the funds already picked are drawn at once and only a change after it is animated
  const fresh = useRef(true);
  // What the chart's callbacks should see, since they outlive a render
  const latest = useRef({ points, times, lines, name, view, events });
  const markers = useRef<ISeriesMarkersPluginApi<Time>>(undefined);
  const accentColor = useRef<string>(ACCENT.light.line);
  // A line is drawn once there are two points to draw; more points arriving after that don't make the chart again
  const ready = points.length >= 2;

  const getColor = (id: string) =>
    picked.find(slot => slot.id === id)?.color ?? LINE_COLORS[0] ?? "#64748b";
  const colorOfRef = useRef(getColor);

  const buildMarkers = () => {
    const { times: at, events: happened } = latest.current;
    return findMarkerTimes(at, happened).map(time => ({
      time,
      position: "belowBar" as const,
      shape: "circle" as const,
      color: accentColor.current,
      size: 1,
      text: happened.length === 1 ? "Started" : "",
    }));
  };

  const paint = () => {
    const {
      points: all,
      times: at,
      lines: known,
      view: shown,
    } = latest.current;
    const base = all[0]?.value ?? 0;
    const mine = ownLine(all, shown);
    area.current?.setData(
      mine.map((value, i) => ({ time: at[i] as UTCTimestamp, value }))
    );
    funds.current.forEach((fund, id) =>
      drawFund(
        fund,
        known.find(line => line.id === id)?.values,
        at,
        shown,
        base
      )
    );
    markers.current?.setMarkers(buildMarkers());
  };
  const paintRef = useRef(paint);

  const placeDot = () => {
    const { points: all, times: at } = latest.current;
    const x = chart.current
      ?.timeScale()
      .timeToCoordinate(at.at(-1) as UTCTimestamp);
    const { view: shown } = latest.current;
    const y = area.current?.priceToCoordinate(ownLine(all, shown).at(-1) ?? 0);
    // The same place again is no change, so it doesn't set the chart going round again
    setDot(current => {
      if (x == null || y == null) return undefined;
      const isSamePlace =
        current &&
        Math.abs(current.x - x) < 0.5 &&
        Math.abs(current.y - y) < 0.5;
      return isSamePlace ? current : { x, y };
    });
  };
  const placeDotRef = useRef(placeDot);

  // What the chart's callbacks should see is brought up to date after each drawing, before any effect runs
  useLayoutEffect(() => {
    latest.current = { points, times, lines, name, view, events };
    colorOfRef.current = getColor;
    paintRef.current = paint;
    placeDotRef.current = placeDot;
  });

  useEffect(() => {
    const host = canvas.current;
    if (!host || !inView || !ready) return;

    const dark = resolvedTheme === "dark";
    const accent = dark ? ACCENT.dark : ACCENT.light;
    accentColor.current = accent.line;
    const biggest = Math.max(
      ...latest.current.points.map(({ value }) => value)
    );
    const shape = getFormats(latest.current.view, biggest);
    const api = createChart(
      host,
      buildTradingChartOptions(dark, accent, shape.axis)
    );
    const portfolio = api.addSeries(AreaSeries, {
      lineColor: accent.line,
      lineWidth: 3,
      topColor: accent.top,
      bottomColor: accent.bottom,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerRadius: 5,
      priceFormat: shape.series,
    });
    chart.current = api;
    area.current = portfolio;
    markers.current = createSeriesMarkers(portfolio, []);
    funds.current = new Map();
    fresh.current = true;
    paintRef.current();
    api.timeScale().fitContent();

    const onMove = (param: MouseEventParams<Time>) => {
      const {
        times: at,
        points: all,
        view: shown,
        name: ownName,
        lines: known,
      } = latest.current;
      const index =
        param.time === undefined ? -1 : at.indexOf(param.time as UTCTimestamp);
      const compared: ComparedFund[] = [];
      funds.current.forEach(({ wanted }, id) => {
        const fund = known.find(line => line.id === id);
        const value = fund?.values[index];
        if (!wanted || !fund || value === undefined) return;
        compared.push({
          name: fund.name,
          value,
          color: colorOfRef.current(id),
        });
      });

      const tooltip = buildTooltip({
        index,
        points: all,
        view: shown,
        name: ownName,
        color: accent.line,
        funds: compared,
      });
      if (!param.point || !tooltip) return setTip(undefined);
      setTip({
        x: param.point.x,
        y: param.point.y,
        width: host.clientWidth,
        ...tooltip,
      });
    };
    api.subscribeCrosshairMove(onMove);

    const settle = () => requestAnimationFrame(() => placeDotRef.current());
    const resize = new ResizeObserver(settle);
    resize.observe(host);

    const timers = reduced
      ? [setTimeout(() => (setWiped(true), setLanded(true), settle()), 0)]
      : [
          setTimeout(() => setWiped(true), 60),
          setTimeout(() => (setLanded(true), settle()), REVEAL_MS + 80),
        ];

    return () => {
      timers.forEach(clearTimeout);
      resize.disconnect();
      api.unsubscribeCrosshairMove(onMove);
      funds.current.forEach(
        ({ frame }) => frame && cancelAnimationFrame(frame)
      );
      api.remove();
      chart.current = undefined;
      area.current = undefined;
      markers.current = undefined;
      funds.current = new Map();
      setTip(undefined);
      setDot(undefined);
      setWiped(false);
      setLanded(false);
    };
  }, [inView, resolvedTheme, ready, reduced]);

  const slideLine = (id: string, to: 0 | 1, instant: boolean) => {
    const api = chart.current;
    const fund = funds.current.get(id);
    if (!api || !fund) return;

    slideFundLine(fund, to, {
      instant,
      render: () => {
        const {
          lines: known,
          times: at,
          view: shown,
          points: all,
        } = latest.current;
        drawFund(
          fund,
          known.find(line => line.id === id)?.values,
          at,
          shown,
          all[0]?.value ?? 0
        );
      },
      onTick: () => placeDotRef.current(),
      onDone: () => {
        if (to === 0 && funds.current.get(id) === fund) {
          if (chart.current === api) api.removeSeries(fund.series);
          funds.current.delete(id);
        }
        placeDotRef.current();
      },
    });
  };

  useEffect(() => {
    const api = chart.current;
    if (!api || !inView) return;

    const biggest = Math.max(
      ...latest.current.points.map(({ value }) => value)
    );
    const shape = getFormats(latest.current.view, biggest);
    const instant = fresh.current || reduced;
    fresh.current = false;

    for (const { id, color } of picked) {
      let fund = funds.current.get(id);
      if (!fund) {
        const series = api.addSeries(LineSeries, {
          color: withAlpha(color, instant ? 1 : 0),
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerRadius: 4,
          priceFormat: shape.series,
        });
        fund = { series, color, progress: instant ? 1 : 0, wanted: true };
        funds.current.set(id, fund);
      }
      const settled = fund.wanted && fund.progress === 1;
      fund.wanted = true;
      fund.color = color;
      if (!settled) slideLine(id, 1, instant);
    }
    funds.current.forEach((fund, id) => {
      if (fund.wanted && !picked.some(slot => slot.id === id)) {
        fund.wanted = false;
        slideLine(id, 0, instant);
      }
    });
    requestAnimationFrame(() => placeDotRef.current());
  }, [inView, resolvedTheme, ready, reduced, picked]);

  useEffect(() => {
    if (!chart.current) return;
    paintRef.current();
    chart.current.timeScale().fitContent();
    requestAnimationFrame(() => placeDotRef.current());
  }, [points, lines, events]);

  useEffect(() => {
    const api = chart.current;
    if (!api) return;
    const shape = getFormats(
      view,
      Math.max(...latest.current.points.map(({ value }) => value))
    );
    api.applyOptions({ localization: { priceFormatter: shape.axis } });
    area.current?.applyOptions({ priceFormat: shape.series });
    funds.current.forEach(({ series }) =>
      series.applyOptions({ priceFormat: shape.series })
    );
    paintRef.current();
    api.timeScale().fitContent();
    requestAnimationFrame(() => placeDotRef.current());
  }, [view]);

  const own = changeOver(points);

  return (
    <div className="flex flex-col gap-3">
      <TradingChartLegend
        name={name}
        change={own}
        lines={lines}
        picked={picked}
        chips={chips}
        isReducedMotion={reduced}
        view={view}
        onView={setView}
        onToggle={toggle}
      />

      <div
        ref={frame}
        role="img"
        aria-label={label}
        style={{ height: HEIGHT }}
        className="relative w-full outline-none select-none [-webkit-tap-highlight-color:transparent]"
      >
        <div
          ref={canvas}
          style={{
            clipPath: wiped ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
            transition: reduced
              ? "none"
              : `clip-path ${REVEAL_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
          className="absolute inset-0"
        />
        {points.length < 2 ? (
          <div className="text-ink-400 absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm">
            <span className="bg-ink-400/10 flex size-11 items-center justify-center rounded-full">
              <PiChartLineDuotone aria-hidden="true" className="size-6" />
            </span>
            <p>Not enough history to draw yet</p>
          </div>
        ) : (
          <ChartLoader visible={!wiped} />
        )}
        {landed && dot && <EndDot x={dot.x} y={dot.y} />}
        {tip && <FloatingTooltip tip={tip} />}
      </div>
    </div>
  );
}
