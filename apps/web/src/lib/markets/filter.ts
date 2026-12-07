import type { Stock } from "@/types/markets";

export const compareLiquidity = (first: Stock, second: Stock) =>
  (second.liquidity ?? 0) - (first.liquidity ?? 0);
