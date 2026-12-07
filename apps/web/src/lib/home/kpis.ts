import {
  formatAmount,
  formatCount,
  formatPercent,
  formatSignedAmount,
} from "@/lib/format";
import { sumDeposited } from "@/lib/money/performance";
import { computePortfolioValue, isLive } from "@/lib/portfolios/portfolio";
import { changeTone } from "@/lib/tone";

import type { Kpi } from "@/types/home";
import type { Portfolio } from "@/types/portfolios";

const sum = (numbers: number[]) =>
  numbers.reduce((total, value) => total + value, 0);

export function buildKpis(portfolios: Portfolio[]): Kpi[] {
  const live = portfolios.filter(isLive);
  const values = live.map(portfolio => computePortfolioValue(portfolio) ?? 0);
  const total = sum(values);
  const put = sum(live.map(sumDeposited));
  const profit = total - put;
  const cash = sum(live.map(portfolio => portfolio.cash));

  return [
    {
      id: "value",
      label: "Total value",
      value: formatAmount(total),
      amount: total,
      caption: `USDC across ${formatCount(live.length, "live strategy")}`,
    },
    {
      id: "deposited",
      label: "Invested",
      value: formatAmount(put),
      amount: put,
      caption: "USDC you put in",
    },
    {
      id: "profit",
      label: "Profit",
      value: formatSignedAmount(profit),
      amount: profit,
      caption: put
        ? `${formatPercent(profit / put, { signed: true })} on what you put in`
        : "nothing put in yet",
      tone: changeTone(profit),
    },
    {
      id: "inStocks",
      label: "In stocks",
      value: formatAmount(total - cash),
      amount: total - cash,
      caption: "USDC, at today's prices",
    },
    {
      id: "cash",
      label: "Cash ready",
      value: formatAmount(cash),
      amount: cash,
      caption: "USDC to buy with",
    },
  ];
}
