import { returnOnDeposit } from "@/lib/money/performance";
import type { Portfolio } from "@/types/portfolios";
import { isLive, computePortfolioValue } from "./portfolio";

export const PORTFOLIO_VIEWS = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "drafts", label: "Drafts" },
  { id: "winning", label: "Winning" },
  { id: "losing", label: "Losing" },
] as const;
export type PortfolioView = (typeof PORTFOLIO_VIEWS)[number]["id"];

export const PORTFOLIO_SORTS = [
  { id: "profit", label: "Most profitable" },
  { id: "value", label: "Biggest" },
  { id: "newest", label: "Newest" },
] as const;
export type PortfolioSort = (typeof PORTFOLIO_SORTS)[number]["id"];

export const isInView = (portfolio: Portfolio, view: PortfolioView) => {
  if (view === "live") return isLive(portfolio);
  if (view === "drafts") return portfolio.status === "draft";
  if (view === "winning")
    return isLive(portfolio) && returnOnDeposit(portfolio) > 0;
  if (view === "losing")
    return isLive(portfolio) && returnOnDeposit(portfolio) < 0;
  return true;
};

export const countByView = (portfolios: Portfolio[]) =>
  Object.fromEntries(
    PORTFOLIO_VIEWS.map(({ id }) => [
      id,
      portfolios.filter(portfolio => isInView(portfolio, id)).length,
    ])
  ) as Record<PortfolioView, number>;

// The portfolios in the order a sort asks for, a draft (which has nothing to rank by) after the live ones
export function sortPortfolios(portfolios: Portfolio[], sort: PortfolioSort) {
  const key = (portfolio: Portfolio) =>
    sort === "newest"
      ? new Date(portfolio.createdAt).getTime()
      : isLive(portfolio)
        ? sort === "profit"
          ? returnOnDeposit(portfolio)
          : (computePortfolioValue(portfolio) ?? 0)
        : Number.NEGATIVE_INFINITY;

  return portfolios.toSorted((first, second) => key(second) - key(first));
}
