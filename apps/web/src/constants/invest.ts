import type { OfferKind } from "@/types/invest";

export type InvestFilter = "all" | "baskets" | "etfs" | "strategies";

export const INVEST_FILTERS: { value: InvestFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "baskets", label: "Baskets" },
  { value: "etfs", label: "ETFs" },
  { value: "strategies", label: "Strategies" },
];

export const OFFER_LABEL: Record<OfferKind, string> = {
  basket: "Basket",
  etf: "ETF",
  fund: "Strategy",
  vault: "Private vault",
};

export const FILTER_OF_KIND: Record<OfferKind, InvestFilter> = {
  basket: "baskets",
  etf: "etfs",
  fund: "strategies",
  vault: "strategies",
};

export const isInvestFilter = (value?: string): value is InvestFilter =>
  INVEST_FILTERS.some(filter => filter.value === value);
