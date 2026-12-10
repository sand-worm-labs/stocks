"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { PortfolioStatus } from "@/constants/portfolio";

export type ListedStrategy = {
  id: string;
  name: string;
  status: PortfolioStatus;
};

const StrategyListContext = createContext<ListedStrategy[]>([]);
export const useStrategyList = () => useContext(StrategyListContext);

// The app's layout reads the person's strategies once, and every workspace under it lists them
export function StrategyListProvider({
  strategies,
  children,
}: {
  strategies: ListedStrategy[];
  children: ReactNode;
}) {
  return (
    <StrategyListContext value={strategies}>{children}</StrategyListContext>
  );
}
