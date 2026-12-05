// How an amount about to be invested falls on each stock, for the shares that are known
export const splitOf = (
  amount: number,
  stocks: { symbol: string; share?: number }[]
) =>
  stocks.map(({ symbol, share }) => ({
    symbol,
    share,
    usdc: share === undefined ? undefined : amount * share,
  }));
