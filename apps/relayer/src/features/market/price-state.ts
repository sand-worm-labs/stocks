// A pool's side of the trade: which of its tokens is the stock, and how many smallest units make one whole of the stock and of USDC
export type PriceSides = { isStockToken0: boolean; stockUnits: number; quoteUnits: number }

const Q96 = 2 ** 96
// A Uniswap tick is a step of 0.01%: the price is 1.0001 to the power of the tick
const LOG_TICK = Math.log(1.0001)

// Where a stock worth `priceUsd` puts a pool's price: token1 in the smallest units of token0, so a stock that is token1 is priced the other way up
export function pricePoint(priceUsd: number, { isStockToken0, stockUnits, quoteUnits }: PriceSides): { rawPrice: number; sqrtPrice: number } | undefined {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return undefined
  const quotePerStock = (priceUsd * quoteUnits) / stockUnits
  const rawPrice = isStockToken0 ? quotePerStock : 1 / quotePerStock
  return { rawPrice, sqrtPrice: Math.sqrt(rawPrice) }
}

export function toSqrtPriceX96(sqrtPrice: number): bigint {
  return BigInt(Math.floor(sqrtPrice * Q96))
}

export function tickOf(rawPrice: number): number {
  return Math.floor(Math.log(rawPrice) / LOG_TICK)
}
