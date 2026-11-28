// The stock tokens have 8 decimals and USDC has 6: the number of smallest units in one whole of each
export const STOCK_DECIMALS = 1e8
export const USDC_DECIMALS = 1e6

// Half the pool's dollar depth on each side, at the stock's price, in the smallest units
export function seedAmounts(depthUsd: number, priceUsd: number): { usdc: bigint; stock: bigint } {
  const half = depthUsd / 2
  return { usdc: BigInt(Math.floor(half * USDC_DECIMALS)), stock: BigInt(Math.floor((half / priceUsd) * STOCK_DECIMALS)) }
}
