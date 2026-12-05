// A test pool far from what the stock's token really trades at is wrong: buying from it would show a gain or a loss the moment it was set
// right, or hand someone stock for a fraction of its worth. This happened with a stock split, where the pool was made at the share's price
// and not the token's. So buying is refused until the pool is corrected. Selling is never refused: it is how someone gets out.

// The most a pool's price may differ from the market's, as a fraction. Pools drift a few percent while nothing keeps them at their price.
export const MOST_PRICE_GAP = 0.1;

export const priceGap = (poolPrice: number, marketPrice: number) =>
  poolPrice / marketPrice - 1;

// Why these can't be bought now, or nothing when every pool is close to the market
export function findReasonNotToBuy(
  pools: { symbol: string; price: number }[],
  market: Record<string, number>
): string | undefined {
  for (const { symbol, price } of pools) {
    const real = market[symbol];
    if (!real)
      return `The real market price of ${symbol} couldn't be read to check its test pool against, so it can't be bought now. Try again in a minute`;
    if (Math.abs(priceGap(price, real)) > MOST_PRICE_GAP)
      return `${symbol}'s test pool is priced at ${price.toFixed(2)} USDC, but the stock trades at ${real.toFixed(2)}. Buying is paused until the pool is corrected`;
  }
  return undefined;
}
