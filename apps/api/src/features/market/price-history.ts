import { underlyingTicker } from "./stock";

// A rule reads back as far as 1000 trading days, about four years, so five years of closes always cover it
export const HISTORY_YEARS = 5;

type ReadCloses = (ticker: string) => Promise<number[]>;

// The stocks as listed, with the daily closes of the share behind each of those asked for. The list carries no prices over time, and a
// rule about the market (a dip, a price past a level) can't be checked without them. A stock whose closes can't be read is left without:
// its rule then says so, and nothing is bought on prices that aren't there.
export async function addPriceHistory<T extends { symbol: string }>(
  stocks: T[],
  symbols: string[],
  readCloses: ReadCloses
): Promise<(T & { series?: number[] })[]> {
  const wanted = new Set(symbols.map(symbol => symbol.toLowerCase()));
  return Promise.all(
    stocks.map(async stock => {
      if (!wanted.has(stock.symbol.toLowerCase())) return stock;
      const series = await readCloses(underlyingTicker(stock.symbol));
      return series.length ? { ...stock, series } : stock;
    })
  );
}
