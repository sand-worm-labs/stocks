import { TradingChart } from "@/components/Charts/TradingChart";
import { Card } from "@/components/ui/card";
import { buildBenchmarkLines } from "@/lib/benchmarks/compare";
import { formatPercent } from "@/lib/format";
import { withLiveEnd } from "@/lib/money/history";
import {
  changeOver,
  findWorstDip,
  holdPeriod,
  valueOverWeek,
} from "@/lib/money/performance";
import type { ChartData } from "@/lib/portfolios/chart";
import { computePortfolioValue } from "@/lib/portfolios/portfolio";
import type { Benchmark } from "@/types/benchmarks";
import type { Portfolio } from "@/types/portfolios";

// `chart` holds the real prices this strategy's line is worked out from; without it, the line is the made-up one
type ValueCardProps = {
  portfolio: Portfolio;
  benchmarks: Benchmark[];
  now: string;
  chart?: ChartData;
};

export function ValueCard({
  portfolio,
  benchmarks,
  now,
  chart,
}: ValueCardProps) {
  const real = chart?.histories[portfolio.id];
  const points = real
    ? withLiveEnd(
        real,
        computePortfolioValue(portfolio) ?? 0,
        new Date(now).getTime()
      )
    : valueOverWeek(portfolio, now);
  // With a real line, the heading is read from it, so the words and the drawing can't disagree
  const change = real ? changeOver(points) : (portfolio.weekChange ?? 0);
  const dip = real ? findWorstDip(points) : (portfolio.worstDip ?? 0);
  const period = real ? "since you bought" : holdPeriod(portfolio, now).text;

  return (
    <Card className="flex flex-col gap-3.5 rounded-[14px] p-4 md:px-6 md:py-[22px]">
      <h3 className="text-[17px] font-medium">
        {change >= 0 ? "Up" : "Down"} {formatPercent(Math.abs(change))} {period}
        , worst dip {formatPercent(dip, { signed: true })}.
      </h3>
      <TradingChart
        points={points}
        lines={buildBenchmarkLines(
          benchmarks,
          points,
          real ? chart?.funds : undefined
        )}
        events={real ? chart?.events : undefined}
        label="The value of the strategy over the last week, against index funds and ETFs"
      />
    </Card>
  );
}
