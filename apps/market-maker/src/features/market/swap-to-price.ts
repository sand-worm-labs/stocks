import { pricePoint, toSqrtPriceX96, type PriceSides } from "./price-state.js"

export type Swap = {
  // Which token goes in: token0 pushes the price down, token1 pushes it up
  isToken0In: boolean
  amountIn: bigint
  // Where the swap may not go past, with a little room so that rounding cannot make it fail
  sqrtPriceLimitX96: bigint
}

type Stand = { reserve0: bigint; reserve1: bigint; feeBps: number }

// How far past the target the swap's limit sits, as a fraction of the price
const LIMIT_ROOM = 0.002

// The trade that takes a constant-product pool from where it stands to `targetPrice` (token1 per token0, in the smallest units), fee included.
// With x and y in the pool and g = 1 / (1 - fee): token1 going in, `a` of it after the fee (a * g in all), leaves the price at (y + a g)(y + a) / (x y);
// token0 going in, `b` after the fee, leaves it at x y / ((x + b)(x + b g)). Setting that to the target gives a quadratic, solved here.
export function swapToPrice({ reserve0, reserve1, feeBps }: Stand, targetPrice: number): Swap | undefined {
  const x = Number(reserve0)
  const y = Number(reserve1)
  if (x <= 0 || y <= 0 || !Number.isFinite(targetPrice) || targetPrice <= 0) return undefined

  const g = 1 / (1 - feeBps / 10_000)
  const isToken0In = targetPrice < y / x
  const amountIn = isToken0In ? token0In(x, y, g, targetPrice) : token1In(x, y, g, targetPrice)
  if (!(amountIn >= 1)) return undefined

  const limit = targetPrice * (isToken0In ? 1 - LIMIT_ROOM : 1 + LIMIT_ROOM)
  return { isToken0In, amountIn: BigInt(Math.ceil(amountIn)), sqrtPriceLimitX96: toSqrtPriceX96(Math.sqrt(limit)) }
}

function token1In(x: number, y: number, g: number, target: number): number {
  const a = (-y * (1 + g) + Math.sqrt((y * (1 + g)) ** 2 - 4 * g * (y * y - target * x * y))) / (2 * g)
  return a * g
}

function token0In(x: number, y: number, g: number, target: number): number {
  const b = (-x * (1 + g) + Math.sqrt((x * (1 + g)) ** 2 - 4 * g * (x * x - (x * y) / target))) / (2 * g)
  return b * g
}

// The prices to aim a series of `count` trades at, from `now` to `target`: each leg moves the price a random share of the way (by the logarithm of the price,
// so a rise and a fall of the same size are the same size), and the last leg ends on the target. Shares never get small enough to make a leg pointless.
export function legsToward(now: number, target: number, count: number, random: () => number = Math.random): number[] {
  if (count <= 1) return [target]
  const weights = Array.from({ length: count }, () => 0.2 + random())
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const move = Math.log(target / now)

  const legs: number[] = []
  let covered = 0
  for (const weight of weights.slice(0, -1)) {
    covered += weight / total
    legs.push(now * Math.exp(move * covered))
  }
  return [...legs, target]
}

// The price a pool aims for, as the pool holds it: token1 per token0 in the smallest units
export function targetRawPrice(priceUsd: number, sides: PriceSides): number | undefined {
  return pricePoint(priceUsd, sides)?.rawPrice
}
