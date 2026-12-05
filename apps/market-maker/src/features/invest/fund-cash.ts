import type { Address } from "viem";

// $1, the least the vault will trade
export const MIN_TRADE = 1_000_000n;
const BPS = 10_000n;
const Q192 = 2n ** 192n;

// What a vault still has to buy of each stock, and the stocks its stop rules have sold, which are not bought again
export type FundState = {
  fromBlock: bigint;
  owed: Record<Address, bigint>;
  exited: Address[];
};

// New money is owed to the stocks in equal parts. The part of a stock that a stop has sold stays as cash.
export function owe(
  state: FundState,
  invested: bigint,
  stocks: Address[]
): FundState {
  const part = invested / BigInt(stocks.length);
  const owed = { ...state.owed };
  for (const stock of stocks) {
    if (state.exited.includes(stock)) continue;
    owed[stock] = (owed[stock] ?? 0n) + part;
  }
  return { ...state, owed };
}

export function exit(state: FundState, stock: Address): FundState {
  const owed = { ...state.owed };
  delete owed[stock];
  return { ...state, owed, exited: [...state.exited, stock] };
}

// How much of what is owed to buy now. A buy moves the pool's price against itself, and the vault refuses one that brings less than its slippage
// allows, so a large amount goes in over several rounds. Each is half the largest that would pass, which leaves room for a price that has drifted.
export function nextBuy(
  affordable: bigint,
  poolUsdc: bigint,
  slippageBps: number
): bigint {
  const largest =
    (poolUsdc * BigInt(slippageBps)) / (BPS - BigInt(slippageBps));
  const piece = largest / 2n;
  // A rest too small to trade would never be bought, so it goes with this one
  if (affordable - piece < MIN_TRADE) return affordable;
  return piece;
}

// The fewest stock units a buy may bring: the pool's price now, less the slippage the fund's rules allow
export function leastStock(
  usdcIn: bigint,
  sqrtPriceX96: bigint,
  isUsdcToken0: boolean,
  slippageBps: number
): bigint {
  const priceSquared = sqrtPriceX96 * sqrtPriceX96;
  const atPrice = isUsdcToken0
    ? (usdcIn * priceSquared) / Q192
    : (usdcIn * Q192) / priceSquared;
  return (atPrice * (BPS - BigInt(slippageBps))) / BPS;
}

// What is owed can't be more than the cash there is: money taken out before it was bought is no longer owed
export function withinCash(state: FundState, cash: bigint): FundState {
  const total = Object.values(state.owed).reduce((sum, part) => sum + part, 0n);
  if (total <= cash) return state;
  const owed = Object.fromEntries(
    Object.entries(state.owed).map(([stock, part]) => [
      stock,
      (part * cash) / total,
    ])
  );
  return { ...state, owed };
}
