// ------------------------------------------------------------------------------------------------------------------------ the price a pool keeps
// A pool's price is kept as a square root times 2^96
export const Q96 = 2 ** 96

// A Uniswap tick is a step of 0.01%: the price is 1.0001 to the power of the tick
export const LOG_TICK = Math.log(1.0001)

// ------------------------------------------------------------------------------------------------------------------------ the price a stock puts a pool at
// A pool's side of the trade: which of its tokens is the stock, and how many smallest units make one whole of the stock and of USDC
export type PriceSides = { isStockToken0: boolean; stockUnits: number; quoteUnits: number }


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

// ------------------------------------------------------------------------------------------------------------------------ what a pool holds
// What a pool's price and liquidity say, in the token it trades the stock against.
type PoolReading = { sqrtPriceX96: bigint; liquidity: bigint }

type PoolSides = { isStockToken0: boolean; stockDecimals: number; quoteDecimals: number }

type Depth = {
  // What one share costs, in the quote token
  priceInQuote: number
  // How much the pool holds across the price range it is trading in, counted twice (both sides are worth the same at the price): this decides how far a
  // trade moves the price. It is not the pool's whole balance, and a v4 pool has no balance of its own to count.
  depthInQuote: number
}

// Uniswap v3, Slipstream and v4 all keep the price as a square root times 2^96 and the depth as one number L, so one formula reads them all.
export function depthOf({ sqrtPriceX96, liquidity }: PoolReading, { isStockToken0, stockDecimals, quoteDecimals }: PoolSides): Depth | undefined {
  if (sqrtPriceX96 === 0n) return undefined

  const sqrtPrice = Number(sqrtPriceX96) / Q96
  const decimalShift = 10 ** (stockDecimals - quoteDecimals)
  const quoteUnits = 10 ** quoteDecimals

  // Token1 per token0, in the smallest units of each. In the range the pool trades in it holds L / sqrt(price) of token0 and L * sqrt(price) of token1.
  const priceInQuote = isStockToken0 ? sqrtPrice * sqrtPrice * decimalShift : decimalShift / (sqrtPrice * sqrtPrice)
  const quoteHeld = isStockToken0 ? Number(liquidity) * sqrtPrice : Number(liquidity) / sqrtPrice
  return { priceInQuote, depthInQuote: (2 * quoteHeld) / quoteUnits }
}

// ------------------------------------------------------------------------------------------------------------------------ what a new pool is given
// The stock tokens count in 8 decimal places and USDC in 6; a unit is the smallest amount of each, so one whole is that many units
export const STOCK_PLACES = 8
export const USDC_PLACES = 6
export const STOCK_UNITS = 10 ** STOCK_PLACES
export const USDC_UNITS = 10 ** USDC_PLACES

// Half the pool's dollar depth on each side, at the stock's price, in the smallest units
export function seedAmounts(depthUsd: number, priceUsd: number): { usdc: bigint; stock: bigint } {
  const half = depthUsd / 2
  return { usdc: BigInt(Math.floor(half * USDC_UNITS)), stock: BigInt(Math.floor((half / priceUsd) * STOCK_UNITS)) }
}
