import { DRAFT_STAGE, PORTFOLIO_PENDING_TEXT } from "@/constants/portfolio";
import { searchBy } from "@/lib/search";

import type { Portfolio } from "@/types/portfolios";

export const isLive = (portfolio: Portfolio) => portfolio.status === "live";

// Only a live portfolio has a value: a draft holds nothing yet.
export const computePortfolioValue = (portfolio: Portfolio) =>
  isLive(portfolio)
    ? portfolio.holdings.reduce((sum, { value }) => sum + value, portfolio.cash)
    : undefined;

// The live portfolios, biggest first: the order a model's colour and its place on the page follow
export const rankByValue = (portfolios: Portfolio[]) =>
  portfolios
    .filter(isLive)
    .toSorted(
      (first, second) =>
        (computePortfolioValue(second) ?? 0) -
        (computePortfolioValue(first) ?? 0)
    );

export const listHeldSymbols = (portfolios: Portfolio[]) =>
  new Set(
    portfolios
      .filter(isLive)
      .flatMap(({ holdings }) => holdings.map(({ symbol }) => symbol))
  );

export function describeStatus(portfolio: Portfolio) {
  const { status } = portfolio;
  if (status === "live") return "Live";
  if (status === "closed") return "Closed";
  return status === "draft" && portfolio.stage
    ? DRAFT_STAGE[portfolio.stage].label
    : PORTFOLIO_PENDING_TEXT[status];
}

export const searchPortfolios = (portfolios: Portfolio[], query: string) =>
  searchBy(portfolios, query, ({ name, brief }) => `${name} ${brief}`);

export const listExposure = (portfolios: Portfolio[], symbol: string) =>
  portfolios.filter(isLive).flatMap(portfolio => {
    const holding = portfolio.holdings.find(held => held.symbol === symbol);
    if (!holding) return [];

    return {
      portfolio,
      value: holding.value,
      weight:
        holding.value / (computePortfolioValue(portfolio) ?? holding.value),
      gain: holding.value - holding.cost,
      gainRate: holding.value / holding.cost - 1,
    };
  });
