"use client";

import { useRef, useState } from "react";

import { useLivePortfolios } from "@/components/Portfolios/useLivePortfolios";
import { Reveal } from "@/components/Reveal/Reveal";
import { SearchInput } from "@/components/SearchInput/SearchInput";
import { Pagination } from "@/components/ui/pagination";
import { formatAmount, formatPercent, formatSignedAmount } from "@/lib/format";
import {
  aggregateStocks,
  groupHoldingsByModel,
  matchesSearch,
  type ModelHoldings,
  type StockRow,
  summarizeHoldings,
} from "@/lib/holdings/groups";
import { buildAllocation } from "@/lib/home/allocation";
import { changeTone } from "@/lib/tone";
import type { Portfolio } from "@/types/portfolios";

import { AllStocksTable } from "./AllStocksTable";
import { HoldingsSummary } from "./HoldingsSummary";
import { HoldingsSwarm } from "./HoldingsSwarm";
import { HoldingsViewTabs } from "./HoldingsViewTabs";
import { ModelHoldingsCard } from "./ModelHoldingsCard";

const OPEN_MODELS = 5;

const MODELS_PER_PAGE = 10;

const STOCKS_PER_PAGE = 25;

type HoldingsSectionProps = {
  portfolios: Portfolio[];
  addresses: Record<string, string>;
  names: { symbol: string; name: string }[];
  view: "models" | "stocks";
  query: string;
};

// Every stock held: what it comes to, drawn, then listed. With nothing held there is nothing here: the page says so higher up.
export function HoldingsSection({
  portfolios,
  addresses,
  names,
  view,
  query,
}: HoldingsSectionProps) {
  const live = useLivePortfolios(portfolios, addresses);
  const models = groupHoldingsByModel(live, names);
  const searching = query.trim() !== "";

  if (models.length === 0 && !searching) return null;

  const { value, gain, gainRate, ...counts } = summarizeHoldings(models);
  const slices = buildAllocation(live).filter(({ id }) => id !== "cash");
  const figures = [
    {
      id: "stocks",
      label: "Stocks",
      value: String(counts.stocks),
      caption: "different ones, once each",
    },
    {
      id: "models",
      label: "Strategies",
      value: String(counts.models),
      caption: "holding them",
    },
    {
      id: "gain",
      label: "Profit / loss",
      value: formatSignedAmount(gain),
      caption: `${formatPercent(gainRate, { signed: true })} on what you paid`,
      tone: changeTone(gain),
    },
    {
      id: "paid",
      label: "You paid",
      value: formatAmount(value - gain),
      caption: "USDC, for what you hold",
    },
  ];
  const matching = aggregateStocks(models).filter(stock =>
    matchesSearch(stock, query)
  );
  const matchingModels = models
    .map(model => ({
      ...model,
      rows: model.rows.filter(row => matchesSearch(row, query)),
    }))
    .filter(({ rows }) => rows.length > 0);

  return (
    <section aria-label="Holdings" className="flex flex-col gap-6">
      <h2 className="text-xl font-medium">Holdings</h2>
      <HoldingsSummary
        value={value}
        gain={gain}
        gainRate={gainRate}
        slices={slices}
        figures={figures}
      />
      <Reveal index={1}>
        <HoldingsSwarm stocks={aggregateStocks(models)} />
      </Reveal>
      <div className="flex flex-wrap items-center gap-3">
        <HoldingsViewTabs view={view} query={query} />
        <SearchInput
          param="q"
          label="Search your portfolio"
          placeholder="Search stocks you hold..."
        />
      </div>
      <PagedList
        key={`${view}-${query}`}
        view={view}
        stocks={matching}
        models={matchingModels}
        searching={searching}
      />
    </section>
  );
}

type PagedListProps = {
  view: "models" | "stocks";
  models: ModelHoldings[];
  stocks: StockRow[];
  searching: boolean;
};

function PagedList({ view, models, stocks, searching }: PagedListProps) {
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const size = view === "stocks" ? STOCKS_PER_PAGE : MODELS_PER_PAGE;
  const total = view === "stocks" ? stocks.length : models.length;
  const go = (next: number) => {
    setPage(next);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div
      ref={top}
      className="flex scroll-mt-[calc(var(--shell-top)+1rem)] flex-col gap-6"
    >
      {total === 0 ? (
        <p className="text-ink-400 py-20 text-center text-sm">
          No stocks you hold match.
        </p>
      ) : view === "stocks" ? (
        <AllStocksTable stocks={stocks.slice(page * size, (page + 1) * size)} />
      ) : (
        models
          .slice(page * size, (page + 1) * size)
          .map(model => (
            <ModelHoldingsCard
              key={model.portfolio.id}
              model={model}
              open={searching || model.index < OPEN_MODELS}
            />
          ))
      )}
      <Pagination page={page} pageSize={size} total={total} onPage={go} />
    </div>
  );
}
