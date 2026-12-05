import { marketSymbol } from "@/features/money/venue-prices";
import type { StockChain } from "@/infrastructure/chain/stock-market";

// Which stock each token on the test market is, by its lowercase address. The market's own spelling of the symbol is used where it has one.
export async function symbolsByToken(
  chain: StockChain,
  symbols: string[]
): Promise<Map<string, string>> {
  const tokens = await chain.tokens();
  const spelled = new Map(
    symbols.map(symbol => [marketSymbol(symbol), symbol])
  );
  return new Map(
    [...tokens].map(([symbol, token]) => [
      token.toLowerCase(),
      spelled.get(symbol) ?? symbol,
    ])
  );
}
