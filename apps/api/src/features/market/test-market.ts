import { marketSymbol } from "@/features/money/venue-prices";
import type { StockChain } from "@/infrastructure/chain/stock-market";

// A slow chain must not hold up the list of stocks
const ANSWER_WITHIN_MS = 8_000;

export type TestMarketHas = (symbol: string) => boolean;

const NONE: TestMarketHas = () => false;

// Which stocks our test market has, asked each time the list of stocks is made. When the chain can't be read there are none, so only
// stocks with a pool on Base can be bought.
export function testMarket(chain: Pick<StockChain, "tokens">) {
  return async (): Promise<TestMarketHas> => {
    let timer: NodeJS.Timeout | undefined;
    const gaveUp = new Promise<undefined>(resolve => {
      timer = setTimeout(() => resolve(undefined), ANSWER_WITHIN_MS);
    });
    const read = chain.tokens().catch(() => undefined);
    const tokens = await Promise.race([read, gaveUp]);
    clearTimeout(timer);

    if (!tokens) return NONE;
    return symbol => tokens.has(marketSymbol(symbol));
  };
}
