import type { Stock } from "@/features/market/types/market.types";

// A pool on Base, or failing that one on our test market, which is where buys are made today
export const isBuyable = (stock: Stock) =>
  stock.liquidity !== undefined || !!stock.isTestOnly;

// A tokenized symbol is its share's ticker plus a lowercase "c" (AAPLc)
export const underlyingTicker = (symbol: string) => symbol.replace(/c$/, "");
