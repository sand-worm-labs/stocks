import { getPricePoint, toSqrtPriceX96, type PriceSides } from "./pool-math.js";

export type Swap = {
  isToken0In: boolean;
  amountIn: bigint;
  sqrtPriceLimitX96: bigint;
};

type Stand = { reserve0: bigint; reserve1: bigint; feeBps: number };

const LIMIT_ROOM = 0.002;

export function swapToPrice(
  { reserve0, reserve1, feeBps }: Stand,
  targetPrice: number
): Swap | undefined {
  const x = Number(reserve0);
  const y = Number(reserve1);
  if (x <= 0 || y <= 0 || !Number.isFinite(targetPrice) || targetPrice <= 0)
    return undefined;

  const grossUp = 1 / (1 - feeBps / 10_000);
  const isToken0In = targetPrice < y / x;
  const amountIn = isToken0In
    ? solveToken0In(x, y, grossUp, targetPrice)
    : solveToken1In(x, y, grossUp, targetPrice);
  if (!(amountIn >= 1)) return undefined;

  const limit = targetPrice * (isToken0In ? 1 - LIMIT_ROOM : 1 + LIMIT_ROOM);
  return {
    isToken0In,
    amountIn: BigInt(Math.ceil(amountIn)),
    sqrtPriceLimitX96: toSqrtPriceX96(Math.sqrt(limit)),
  };
}

function solveToken1In(
  x: number,
  y: number,
  grossUp: number,
  target: number
): number {
  const received =
    (-y * (1 + grossUp) +
      Math.sqrt(
        (y * (1 + grossUp)) ** 2 - 4 * grossUp * (y * y - target * x * y)
      )) /
    (2 * grossUp);
  return received * grossUp;
}

function solveToken0In(
  x: number,
  y: number,
  grossUp: number,
  target: number
): number {
  const received =
    (-x * (1 + grossUp) +
      Math.sqrt(
        (x * (1 + grossUp)) ** 2 - 4 * grossUp * (x * x - (x * y) / target)
      )) /
    (2 * grossUp);
  return received * grossUp;
}

export function splitIntoLegs(
  now: number,
  target: number,
  count: number,
  random: () => number = Math.random
): number[] {
  if (count <= 1) return [target];
  const weights = Array.from({ length: count }, () => 0.2 + random());
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const move = Math.log(target / now);

  const legs: number[] = [];
  let covered = 0;
  for (const weight of weights.slice(0, -1)) {
    covered += weight / total;
    legs.push(now * Math.exp(move * covered));
  }
  return [...legs, target];
}

export function getTargetRawPrice(
  priceUsd: number,
  sides: PriceSides
): number | undefined {
  return getPricePoint(priceUsd, sides)?.rawPrice;
}
