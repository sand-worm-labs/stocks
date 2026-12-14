import type { Warnings } from "@/features/company/company.types";
import type { InsiderSummary } from "@/features/company/insiders";
import { shareOf } from "@/features/research/prices";
import {
  DEFAULT_WEIGHTS,
  scoreCompany,
  type Weights,
} from "@/features/scorecard/score";

import { measureStocks } from "./measure-stocks";
import type { MarketPast } from "./read-shares";

export type ReadWarnings = (
  ticker: string,
  companyName: string
) => Promise<Warnings>;

export type ReadInsiders = (
  ticker: string,
  companyName: string
) => Promise<InsiderSummary | undefined>;

export type CompanyReaders = {
  past: MarketPast;
  readWarnings: ReadWarnings;
  readInsiders: ReadInsiders;
};

type Measured = Awaited<ReturnType<typeof measureStocks>>["stocks"][number];

function newsCounts({ warnings, goodNews, isNewsChecked }: Warnings) {
  if (!isNewsChecked) return undefined;
  const bad = warnings.filter(({ source }) => source === "News").length;
  return { good: goodNews.length, bad };
}

const scoreStock = (
  measured: Measured,
  warned: Warnings,
  insiders: InsiderSummary | undefined,
  weights: Weights
) =>
  scoreCompany(
    { ...measured, insiderBuyers: insiders?.buyers, news: newsCounts(warned) },
    weights
  );

/// Each stock's measures and marks, with who has been dealing in it and anything to be wary of: what a person or an agent looks at before
/// choosing
export async function describeStocks(
  stocks: { symbol: string; name: string }[],
  { past, readWarnings, readInsiders }: CompanyReaders,
  weights: Weights = DEFAULT_WEIGHTS
) {
  const symbols = stocks.map(({ symbol }) => symbol);
  const [measured, warned, dealt] = await Promise.all([
    measureStocks(symbols, past),
    Promise.all(
      stocks.map(({ symbol, name }) => readWarnings(shareOf(symbol), name))
    ),
    Promise.all(
      stocks.map(({ symbol, name }) => readInsiders(shareOf(symbol), name))
    ),
  ]);
  return {
    ...measured,
    weights,
    stocks: measured.stocks.map((stock, i) => ({
      ...stock,
      ...warned[i]!,
      insiders: dealt[i],
      scorecard: scoreStock(stock, warned[i]!, dealt[i], weights),
    })),
  };
}

export type StockDescriptions = Awaited<ReturnType<typeof describeStocks>>;
