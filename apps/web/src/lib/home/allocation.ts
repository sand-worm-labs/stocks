import {
  sumDeposited,
  computeProfit,
  returnOnDeposit,
} from "@/lib/money/performance";
import {
  isLive,
  computePortfolioValue,
  rankByValue,
} from "@/lib/portfolios/portfolio";
import type { Portfolio } from "@/types/portfolios";

// `index` is the model's rank by value, so it has the same colour on every page; cash and the rest have none.
// `change` is the way it is going: what it has gained on what was put in, as a fraction; cash has none.
export type AllocationSlice = {
  id: string;
  label: string;
  value: number;
  index?: number;
  change?: number;
};

export const OTHER_MODELS_ID = "other";

const SHOWN_MODELS = 5;

const computeStockValue = (portfolio: Portfolio) =>
  (computePortfolioValue(portfolio) ?? 0) - portfolio.cash;

export function buildAllocation(portfolios: Portfolio[]): AllocationSlice[] {
  const ranked = rankByValue(portfolios);
  const top = ranked.slice(0, SHOWN_MODELS).map((portfolio, index) => ({
    id: portfolio.id,
    label: portfolio.name,
    value: computeStockValue(portfolio),
    index,
    change: returnOnDeposit(portfolio),
  }));
  const rest = ranked.slice(SHOWN_MODELS);
  const restPut = rest.reduce(
    (sum, portfolio) => sum + sumDeposited(portfolio),
    0
  );
  const others = rest.length
    ? [
        {
          id: OTHER_MODELS_ID,
          label: `${rest.length} other ${rest.length === 1 ? "strategy" : "strategies"}`,
          value: rest.reduce(
            (sum, portfolio) => sum + computeStockValue(portfolio),
            0
          ),
          change: restPut
            ? rest.reduce(
                (sum, portfolio) => sum + computeProfit(portfolio),
                0
              ) / restPut
            : 0,
        },
      ]
    : [];
  const cash = portfolios
    .filter(isLive)
    .reduce((sum, { cash }) => sum + cash, 0);

  return [
    ...top,
    ...others,
    ...(cash > 0 ? [{ id: "cash", label: "Cash (USDC)", value: cash }] : []),
  ];
}
