import type { TooltipRow } from "@/components/Charts/ChartTooltip";
import { formatAmount, formatSignedAmount } from "@/lib/format";
import type { ValuePoint } from "@/lib/money/history";

import {
  formatPercent,
  formatSignedPercentPoints,
  ownLine,
  toPlottedValue,
  type View,
} from "./trading";

// A fund the strategy is compared with, and what it was worth at the point being read
export type ComparedFund = { name: string; value: number; color: string };

type TooltipInput = {
  index: number;
  points: ValuePoint[];
  view: View;
  name: string;
  color: string;
  funds: ComparedFund[];
};

// What the tooltip says at one point of the chart: the strategy and each compared fund, and how far ahead or behind the first fund it is
export function buildTooltip({
  index,
  points,
  view,
  name,
  color,
  funds,
}: TooltipInput) {
  const point = points[index];
  if (!point) return undefined;

  const base = points[0]?.value ?? 0;
  const isReturn = view === "return";
  const say = (value: number) =>
    isReturn
      ? formatPercent(toPlottedValue(value, base, "return"))
      : `${formatAmount(value)} USDC`;

  const own = ownLine(points, view)[index] ?? 0;
  const rows: TooltipRow[] = [
    {
      label: name,
      value: isReturn ? formatPercent(own) : say(point.value),
      color,
    },
  ];
  for (const fund of funds)
    rows.push({
      label: fund.name,
      value: say(fund.value),
      color: fund.color,
      dashed: true,
    });

  return {
    title: point.label,
    rows,
    footer: describeGap(funds[0], {
      view,
      base,
      own,
      value: point.value,
      points,
    }),
  };
}

function describeGap(
  fund: ComparedFund | undefined,
  {
    view,
    base,
    own,
    value,
    points,
  }: {
    view: View;
    base: number;
    own: number;
    value: number;
    points: ValuePoint[];
  }
) {
  if (!fund) return undefined;
  if (view === "return") {
    return `${formatSignedPercentPoints(own - toPlottedValue(fund.value, base, "return"))} against ${fund.name}`;
  }
  // Once money has been moved in or out, the fund's line holds a different sum, so the two aren't compared in USDC
  const hasFlows = points.some(({ flow }) => flow);
  if (hasFlows) return undefined;
  return `${formatSignedAmount(value - fund.value)} USDC against ${fund.name}`;
}
