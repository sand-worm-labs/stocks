import { PiChartLineUp, PiShieldWarning, PiTrendDown } from "react-icons/pi";

import { ShareBars } from "@/components/Report/charts/ShareBars";
import { blockLink, type SectionId } from "@/lib/research/outline";
import type { ResearchResult } from "@/lib/research/result";

import { Lines } from "./Lines";
import { ChecksCard } from "./result/ChecksCard";
import { ResultHeader } from "./result/ResultHeader";
import { ResultMetrics } from "./result/ResultMetrics";
import { SelectionCard } from "./result/SelectionCard";
import {
  type Icon,
  ResultSection,
  SectionHeading,
} from "./result/SectionFrame";
import { SourcesCard } from "./result/SourcesCard";
import { TradabilityCard } from "./result/TradabilityCard";
import { WhatIf } from "./WhatIf";

type Chart = ResearchResult["charts"][number];

type ChartCardProps = {
  icon: Icon;
  chart: Chart;
  link?: string;
  tip: string;
  area?: boolean;
  section: SectionId;
};

function ChartCard({ icon, chart, link, tip, area, section }: ChartCardProps) {
  return (
    <ResultSection>
      <SectionHeading
        icon={icon}
        title={chart.title}
        tip={tip}
        link={link}
        section={section}
      />
      <Lines
        title={chart.title}
        format={chart.format}
        series={chart.series}
        mark={chart.mark}
        area={area}
      />
    </ResultSection>
  );
}

const inUsdc = (amount: number) => Math.round(amount).toLocaleString("en-US");

// What the calculator says on screen, in words, for the printed page
function PrintedOutcome({
  points,
  amount,
}: {
  points: { strategy: number; bench: number }[];
  amount: number;
}) {
  const [first] = points;
  const last = points.at(-1);
  const strategy = (amount * (last?.strategy ?? 1)) / (first?.strategy ?? 1);
  const bench = (amount * (last?.bench ?? 1)) / (first?.bench ?? 1);

  return (
    <p className="hidden text-sm print:block">
      If you had put {amount.toLocaleString("en-US")} USDC in at the start of
      the test, you would have had {inUsdc(strategy)} USDC at the end, against{" "}
      {inUsdc(bench)} USDC in the S&P 500.
    </p>
  );
}

// What research found, laid out for someone deciding whether to buy: the answer, the four numbers that matter most to them, a calculator to
// try their own money, then the risks and what it would take to buy. The full work is in the one notebook on Sandworm, which each section links to.
export function ResearchResultView({
  result,
  amount,
}: {
  result: ResearchResult;
  amount: number;
}) {
  const {
    metrics,
    charts,
    checks,
    holdings,
    tradability,
    selection,
    sources,
    notebook,
    blocks,
    dataNote,
  } = result;
  // Where in the notebook each part of the report is worked out
  const openPart = (id: SectionId) => blockLink(notebook.url, blocks?.[id]);
  const growth = charts.find(({ kind }) => kind === "growth");
  const drop = charts.find(({ kind }) => kind === "drop");
  const [strategy, bench] = growth?.series ?? [];
  const points =
    strategy && bench
      ? strategy.points.map(({ label, value }, i) => ({
          label,
          strategy: value,
          bench: bench.points[i]?.value ?? value,
        }))
      : [];

  return (
    <div className="flex flex-col gap-5">
      <ResultHeader {...result} answerLink={openPart("answer")} />

      {metrics.length > 0 && <ResultMetrics metrics={metrics} />}

      {points.length > 1 && (
        <>
          <div className="print:hidden">
            <WhatIf points={points} amount={amount} year={result.yearRange} />
          </div>
          <PrintedOutcome points={points} amount={amount} />
        </>
      )}

      {checks.length > 0 && (
        <ChecksCard checks={checks} link={openPart("checks")} />
      )}

      {growth && (
        <ChartCard
          icon={PiChartLineUp}
          chart={growth}
          section="growth"
          link={openPart("growth")}
          tip="What 1 USDC put in on the first day would have grown to, next to the same money in the S&P 500. The further apart the lines, the bigger the difference."
        />
      )}
      {drop && (
        <ChartCard
          icon={PiTrendDown}
          area
          chart={drop}
          section="drawdown"
          link={openPart("drawdown")}
          tip="How far below its highest point the value was on each day. Deep dips are the times it would have felt worst. The dotted line is the loss you said you'd panic at."
        />
      )}

      {holdings.length > 0 && (
        <ResultSection>
          <SectionHeading
            icon={PiShieldWarning}
            title="Where the risk sits"
            tip="Money is how much you put in each stock. Share of the risk is how much of the ups and downs each one causes. A stock with more risk than money is the one moving your result."
            link={openPart("risk")}
            section="risk"
          />
          <ShareBars holdings={holdings} />
        </ResultSection>
      )}

      {tradability && (
        <TradabilityCard tradability={tradability} link={openPart("buyable")} />
      )}
      {selection.length > 0 && (
        <SelectionCard selection={selection} link={openPart("stocks")} />
      )}
      <SourcesCard
        sources={sources}
        notebook={notebook}
        dataNote={dataNote}
        link={openPart("sources")}
      />
    </div>
  );
}
