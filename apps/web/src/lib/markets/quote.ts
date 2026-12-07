import { fetchInParts, fromMarket, listOf } from "@/lib/api/market";

import { getUnderlyingTicker } from "./stock";

// Oldest first, one close a day
type Quote = {
  price: number;
  name?: string;
  monthChange?: number;
  dayChange?: number;
  series: number[];
};

const TICKERS_PER_CALL = 60;

export async function getQuotes(symbols: string[]) {
  const tickers = Array.from(new Set(symbols.map(getUnderlyingTicker)));
  const found = await fetchInParts(tickers, TICKERS_PER_CALL, async part =>
    Object.entries(
      await fromMarket<Record<string, Quote>>(
        `/market/quotes?tickers=${listOf(part)}`,
        {}
      )
    )
  );

  return new Map(found);
}
