import { cache } from "react";

import { toPortfolio } from "@/lib/strategies/portfolio";
import { getOwnStrategies } from "@/lib/strategies/source";

import type { Portfolio } from "@/types/portfolios";

export const getPortfolios = cache(async (): Promise<Portfolio[]> => {
  const own = await getOwnStrategies();
  return own.map(toPortfolio);
});

export async function getPortfolio(id: string) {
  return (await getPortfolios()).find(portfolio => portfolio.id === id);
}
