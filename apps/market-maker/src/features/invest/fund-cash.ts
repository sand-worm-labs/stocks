import type { Address } from "viem";

// $1, the least the vault will trade
export const MIN_TRADE = 1_000_000n;
const BPS = 10_000n;
const Q192 = 2n ** 192n;

// What a fund still has to buy of each stock, and the stocks its stop rules have sold, which are not bought again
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
