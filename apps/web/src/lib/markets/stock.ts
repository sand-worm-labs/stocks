import type { Stock } from "@/types/markets";

export const hasBasePool = (stock: Stock) => stock.liquidity !== undefined;

// A pool on Base, or failing that one on our test market, which is where buys are made today
export const isBuyable = (stock: Stock) =>
  hasBasePool(stock) || !!stock.isTestOnly;

// A tokenized symbol is its share's ticker plus a lowercase "c" (AAPLc)
export const underlyingTicker = (symbol: string) => symbol.replace(/c$/, "");

// Temporary: a free logo host, until the token registry carries each issuer's own logo
export const stockLogoUrl = (symbol: string) =>
  `https://financialmodelingprep.com/image-stock/${underlyingTicker(symbol)}.png`;
