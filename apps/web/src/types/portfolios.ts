import type { DraftStage, PortfolioStatus } from "@/constants/portfolio";

// What it is worth now, and what was paid for it: `entryPrice` is a unit's price when it was bought, so `cost` is the
// units times that, and `value` is the units at today's price
export type Holding = {
  symbol: string;
  units: number;
  entryPrice: number;
  value: number;
  cost: number;
};

export type PriceCheck = {
  symbol: string;
  problem: "unavailable" | "unchecked" | "off-market" | "thin";
  message: string;
};

export type Portfolio = {
  id: string;
  name: string;
  brief: string;
  status: PortfolioStatus;
  // When it was closed, for a strategy that was
  closedAt?: string;
  stage?: DraftStage;
  createdAt: string;
  holdings: Holding[];
  // Made by this person here, so its money can really be moved; the others are made-up
  own?: boolean;
  // How one of their own trades, once it does: with the wallet's real test USDC, or the simulated money of before
  trading?: "wallet" | "simulated";
  // What is wrong with the prices of what a wallet's strategy holds, as the API found it. Empty when all is well.
  priceChecks?: PriceCheck[];
  cash: number;
  startedAt?: string;
  // Fractions: 0.008 is +0.8%
  weekChange?: number;
  worstDip?: number;
  rules?: { passing: number; total: number; checkedAt: string };
  series: number[];
  note?: string;
  // What an unbuildable brief asked for: this many stocks, each at least this share
  constraint?: { positions: number; minimum: number };
};
