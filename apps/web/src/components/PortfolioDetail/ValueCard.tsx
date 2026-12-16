import { TradingChart } from "@/components/Charts/TradingChart";
import { Card } from "@/components/ui/card";
import { soldOutHeading } from "@/constants/portfolio";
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

// Less than a cent left in it is nothing held
const MIN_VALUE_HELD = 0.01;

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
  const liveValue = computePortfolioValue(portfolio) ?? 0;
  const points = real
    ? withLiveEnd(real, liveValue, new Date(now).getTime())
    : valueOverWeek(portfolio, now);
  // A sale sends the money back to their wallet, so the line falls to nothing while the return is only what the trades made
  const isSoldOut = Boolean(real) && liveValue < MIN_VALUE_HELD;
  // With a real line, the heading is read from it, so the words and the drawing can't disagree
  const change = real ? changeOver(points) : (portfolio.weekChange ?? 0);
  const dip = real ? findWorstDip(points) : (portfolio.worstDip ?? 0);
  const period = real ? "since you bought" : holdPeriod(portfolio, now).text;

  return (
    <Card className="flex flex-col gap-3.5 rounded-[14px] p-4 md:px-6 md:py-[22px]">
      <h2 className="text-[17px] font-medium">
        {isSoldOut ? (
          soldOutHeading(
            change >= 0 ? "Up" : "Down",
            formatPercent(Math.abs(change))
          )
        ) : (
          <>
            {change >= 0 ? "Up" : "Down"} {formatPercent(Math.abs(change))}{" "}
            {period}, worst dip {formatPercent(dip, { signed: true })}.
          </>
        )}
      </h2>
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
