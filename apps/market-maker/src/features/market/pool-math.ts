export const Q96 = 2 ** 96;

export const LOG_TICK = Math.log(1.0001);

export type PriceSides = {
  isStockToken0: boolean;
  stockUnits: number;
  quoteUnits: number;
};

export function getPricePoint(
  priceUsd: number,
  { isStockToken0, stockUnits, quoteUnits }: PriceSides
): { rawPrice: number; sqrtPrice: number } | undefined {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return undefined;
  const quotePerStock = (priceUsd * quoteUnits) / stockUnits;
  const rawPrice = isStockToken0 ? quotePerStock : 1 / quotePerStock;
  return { rawPrice, sqrtPrice: Math.sqrt(rawPrice) };
}

export function toSqrtPriceX96(sqrtPrice: number): bigint {
  return BigInt(Math.floor(sqrtPrice * Q96));
}

export function tickOf(rawPrice: number): number {
  return Math.floor(Math.log(rawPrice) / LOG_TICK);
}

type PoolReading = { sqrtPriceX96: bigint; liquidity: bigint };

type PoolSides = {
  isStockToken0: boolean;
  stockDecimals: number;
  quoteDecimals: number;
};

type Depth = {
  priceInQuote: number;
  depthInQuote: number;
};

export function getDepthUsd(
  { sqrtPriceX96, liquidity }: PoolReading,
  { isStockToken0, stockDecimals, quoteDecimals }: PoolSides
): Depth | undefined {
  if (sqrtPriceX96 === 0n) return undefined;

  const sqrtPrice = Number(sqrtPriceX96) / Q96;
  const decimalShift = 10 ** (stockDecimals - quoteDecimals);
  const quoteUnits = 10 ** quoteDecimals;

  const priceInQuote = isStockToken0
    ? sqrtPrice * sqrtPrice * decimalShift
    : decimalShift / (sqrtPrice * sqrtPrice);
  const quoteHeld = isStockToken0
    ? Number(liquidity) * sqrtPrice
    : Number(liquidity) / sqrtPrice;
  return { priceInQuote, depthInQuote: (2 * quoteHeld) / quoteUnits };
}

export const STOCK_PLACES = 8;
export const USDC_PLACES = 6;
export const STOCK_UNITS = 10 ** STOCK_PLACES;
export const USDC_UNITS = 10 ** USDC_PLACES;

export function seedAmounts(
  depthUsd: number,
  priceUsd: number
): { usdc: bigint; stock: bigint } {
  const half = depthUsd / 2;
  return {
    usdc: BigInt(Math.floor(half * USDC_UNITS)),
    stock: BigInt(Math.floor((half / priceUsd) * STOCK_UNITS)),
  };
}
