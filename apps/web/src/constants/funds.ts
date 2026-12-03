// The words and columns of the Baskets and the Funds & ETFs pages

import type { IconType } from "react-icons";
import { PiChartPieSlice, PiFileText, PiGlobe, PiLock } from "react-icons/pi";

export type Kind = { name: string; description: string; icon: IconType };

export const BASKET_KINDS: Kind[] = [
  {
    name: "Private basket",
    description: "Only you can put money in. No research needed.",
    icon: PiLock,
  },
  {
    name: "Public basket",
    description: "Anyone can invest. It is listed as an ETF.",
    icon: PiGlobe,
  },
];

export const FUND_KINDS: Kind[] = [
  {
    name: "Fund",
    description:
      "Pool money with others in a strategy or basket, with its research published.",
    icon: PiFileText,
  },
  {
    name: "ETF",
    description: "A public basket of stocks, without research.",
    icon: PiChartPieSlice,
  },
];

export const BASKET_COLUMNS = ["Basket", "Who can invest", "Stocks", "Value"];

export const FUND_COLUMNS = ["Name", "Type", "Stocks", "Value", "Research"];

export type FundFilter = "all" | "funds" | "etfs";

export const FUND_FILTERS: { value: FundFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "funds", label: "Funds" },
  { value: "etfs", label: "ETFs" },
];

export const FUND_EMPTY: Record<FundFilter, string> = {
  all: "No funds or ETFs yet",
  funds: "No funds yet",
  etfs: "No ETFs yet",
};
