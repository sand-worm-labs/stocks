import { formatDay, formatTime } from "@/lib/dates";
import type { PricePoint } from "@/lib/markets/history";

import { LEDGER_KIND } from "@/lib/money/trade.constants";
import type { Portfolio } from "@/types/portfolios";
import type { LedgerLine } from "@/types/store";

// `time` is in seconds, for a chart that draws on a clock. `flow` is the money put in (or, below zero, taken out) since the point before,
// which changes the value without being a gain or a loss.
export type ValuePoint = {
  label: string;
  time: number;
  value: number;
  flow?: number;
};

// How far each point is up on the first, as a fraction. Money put in or taken out along the way counts as neither gain nor loss: each step
// is measured on what was there before it. Without any, this is simply value / first value - 1.
export function computeReturns(points: ValuePoint[]): number[] {
  let growth = 1;
  return points.map((point, i) => {
    const before = points[i - 1]?.value;
    if (before) growth *= (point.value - (point.flow ?? 0)) / before;
    return growth - 1;
  });
}

// A wallet strategy over time, from the trades it made and priced only by the market it trades in: at each trade, what it then held at the
// prices then traded; now, at the pools' prices.
export function buildWalletHistory(
  ledger: LedgerLine[],
  pools: Record<string, number>,
  nowMs: number
): ValuePoint[] | undefined {
  const trades = new Map<string, LedgerLine[]>();
  for (const line of ledger)
    trades.set(line.at, [...(trades.get(line.at) ?? []), line]);
  if (!trades.size) return undefined;

  const held = new Map<string, number>();
  const paid = new Map<string, number>();
  let cash = 0;
  const computeWorth = (priceOf: (symbol: string) => number) =>
    [...held].reduce(
      (sum, [symbol, units]) => sum + units * priceOf(symbol),
      cash
    );

  const points = [...trades].map(([at, lines], i): ValuePoint => {
    for (const { symbol, units, price, usdc } of lines) {
      cash += usdc;
      if (!symbol || !units || price === undefined) continue;
      held.set(symbol, (held.get(symbol) ?? 0) + units);
      paid.set(symbol, price);
    }
    const moved = lines
      .filter(
        ({ kind }) =>
          kind === LEDGER_KIND.deposit || kind === LEDGER_KIND.withdraw
      )
      .reduce((sum, { usdc }) => sum + usdc, 0);
    const time = Math.floor(new Date(at).getTime() / 1000);
    return {
      label: label(time),
      time,
      value: computeWorth(symbol => paid.get(symbol) ?? 0),
      flow: i === 0 ? undefined : moved,
    };
  });

  const time = Math.max(
    Math.floor(nowMs / 1000),
    (points.at(-1)?.time ?? 0) + 1
  );
  const now = computeWorth(symbol => pools[symbol] ?? paid.get(symbol) ?? 0);
  return [...points, { label: label(time), time, value: now }];
}

const sumDeposited = ({ holdings, cash }: Portfolio) =>
  holdings.reduce((sum, { cost }) => sum + cost, cash);

const MOST_POINTS = 120;

// What something cost at a moment: the last price at or before it. Before the first price there is, the first one.
export function priceAt(prices: PricePoint[], time: number) {
  let found = prices[0];
  for (const point of prices) {
    if (point.time > time) break;
    found = point;
  }
  return found?.price;
}

const label = (seconds: number) => {
  const findPointAt = new Date(seconds * 1000).toISOString();
  return `${formatDay(findPointAt)}, ${formatTime(findPointAt)}`;
};

function thinOut<T>(items: T[], most: number) {
  if (items.length <= most) return items;
  return Array.from(
    { length: most },
    (_, i) => items[Math.round((i / (most - 1)) * (items.length - 1))] as T
  );
}

export function valueHistory(
  portfolio: Portfolio,
  prices: Record<string, PricePoint[]>,
  nowMs: number,
  most = MOST_POINTS
): ValuePoint[] | undefined {
  if (!portfolio.startedAt) return undefined;
  const start = Math.floor(new Date(portfolio.startedAt).getTime() / 1000);
  const now = Math.max(Math.floor(nowMs / 1000), start);
  const held = portfolio.holdings.filter(
    ({ symbol }) => prices[symbol]?.length
  );
  if (!held.length) return undefined;

  const times = [
    ...new Set([
      start,
      now,
      ...held.flatMap(({ symbol }) =>
        (prices[symbol] ?? []).map(({ time }) => time)
      ),
    ]),
  ]
    .filter(time => time >= start && time <= now)
    .sort((first, second) => first - second);

  const computeWorth = (time: number) =>
    portfolio.cash +
    portfolio.holdings.reduce(
      (sum, { symbol, units, entryPrice }) =>
        sum + units * (priceAt(prices[symbol] ?? [], time) ?? entryPrice),
      0
    );

  return thinOut(times, most).map(time => ({
    label: label(time),
    time,
    value: time === start ? sumDeposited(portfolio) : computeWorth(time),
  }));
}

export function withLiveEnd(
  history: ValuePoint[],
  liveValue: number,
  nowMs: number
): ValuePoint[] {
  const last = history.at(-1);
  const time = Math.floor(nowMs / 1000);
  if (!last || last.time >= time)
    return [
      ...history.slice(0, -1),
      ...(last ? [{ ...last, value: liveValue }] : []),
    ];
  return [...history, { label: label(time), time, value: liveValue }];
}

export function fundValues(
  points: ValuePoint[],
  prices: PricePoint[]
): number[] | undefined {
  const first = points[0];
  const base = first && priceAt(prices, first.time);
  if (!first || !base) return undefined;
  return points.map(
    ({ time }) => first.value * ((priceAt(prices, time) ?? base) / base)
  );
}

export function sumLines(lines: ValuePoint[][]): ValuePoint[] {
  const times = [
    ...new Set(lines.flatMap(line => line.map(({ time }) => time))),
  ].sort((first, second) => first - second);
  const findPointAt = (line: ValuePoint[], time: number) => {
    let found = line[0];
    for (const point of line) {
      if (point.time > time) break;
      found = point;
    }
    return found?.value ?? 0;
  };

  const kept = thinOut(times, MOST_POINTS);
  // The money moved since the point kept before this one, whichever of the lines it moved in
  const computeFlowAt = (time: number, since: number) =>
    lines
      .flat()
      .reduce(
        (sum, point) =>
          point.time > since && point.time <= time
            ? sum + (point.flow ?? 0)
            : sum,
        0
      );

  return kept.map((time, i) => ({
    label: label(time),
    time,
    value: lines.reduce((sum, line) => sum + findPointAt(line, time), 0),
    flow: computeFlowAt(time, kept[i - 1] ?? time) || undefined,
  }));
}
