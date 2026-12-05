import { marketSymbol } from "@/features/money/venue-prices";
import type { StockChain } from "@/infrastructure/chain/stock-market";

// Whether our test market has a pool for the stock, which is one answer to "where can this be bought" when Base itself has none
export async function hasTestPool(
  chain: Pick<StockChain, "tokens" | "pool">,
  symbol: string
) {
  const tokens = await chain.tokens();
  const token = tokens.get(marketSymbol(symbol));
  if (!token) return false;

  const pool = await chain.pool(token);
  return pool !== undefined;
}
