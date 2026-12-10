import type { Report } from "@/types/report";

type Performance = Report["performance"];

export type GrowthRow = {
  label: string;
  portfolio: number;
  benchmark: number;
  held: boolean;
};
export type DrawdownRow = {
  label: string;
  portfolio: number;
  benchmark: number;
};

const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatMonth(start: string, offset: number) {
  const [year = 1970, month = 1] = start.split("-").map(Number);
  return monthFormat.format(new Date(Date.UTC(year, month - 1 + offset, 1)));
}

// A month on a chart's axis is "Jan ’24", not "Jan 2024", so the dates under a chart don't run into each other on a phone
export const formatMonthTick = (label: string) =>
  label.replace(/ \d\d(\d\d)$/, " ’$1");

export function buildGrowthRows({
  start,
  holdoutMonths,
  portfolio,
  benchmark,
}: Performance): GrowthRow[] {
  return portfolio.map((value, i) => ({
    label: formatMonth(start, i),
    portfolio: value / 100,
    benchmark: (benchmark[i] ?? value) / 100,
    held: i >= portfolio.length - 1 - holdoutMonths,
  }));
}

// How far below its highest point so far each value is, as a negative share
function computeDrawdowns(values: number[]) {
  let peak = 0;
  return values.map(value => {
    peak = Math.max(peak, value);
    return value / peak - 1;
  });
}

export function buildDrawdownRows({
  start,
  portfolio,
  benchmark,
}: Performance): DrawdownRow[] {
  const own = computeDrawdowns(portfolio);
  const market = computeDrawdowns(benchmark);
  return own.map((value, i) => ({
    label: formatMonth(start, i),
    portfolio: value,
    benchmark: market[i] ?? 0,
  }));
}
