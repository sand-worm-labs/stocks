import { cachedFor } from "../../common/cached.js"
import { readTokenizedStocks, readSharePrices } from "../../infrastructure/market-data/market-data.js"

export function testSymbolOf(symbol: string): string {
  return symbol.replace(/[^A-Za-z0-9]/g, "")
}

const MAX_NAME_BYTES = 48

export function testNameOf(companyName: string | undefined, symbol: string): string {
  const name = companyName?.trim()
  if (!name) return symbol
  let fitted = name
  while (Buffer.byteLength(fitted) > MAX_NAME_BYTES) fitted = fitted.slice(0, -1)
  return fitted.trimEnd()
}

export type StockPrice = {
  symbol: string
  name: string
  priceUsd: number
}

export type PriceFeed = () => Promise<StockPrice[]>

export const priceBySymbol = (prices: StockPrice[]): Map<string, number> => new Map(prices.map(({ symbol, priceUsd }) => [symbol, priceUsd]))

const STOCKS_KEPT_MS = 10 * 60_000
const PRICES_KEPT_MS = 5 * 60_000

const tickerOf = (symbol: string) => symbol.replace(/c$/, "")

export function createPriceFeed(send: typeof fetch = fetch, now: () => number = Date.now, mostStocks?: number): PriceFeed {
  const stocks = cachedFor(STOCKS_KEPT_MS, () => readTokenizedStocks(send), now)
  const shares = cachedFor(PRICES_KEPT_MS, (tickers: string[]) => readSharePrices(tickers, send), now)

  return async () => {
    const listed = await stocks()
    const prices = await shares([...new Set(listed.map(({ symbol }) => tickerOf(symbol)))])

    const priced = listed.flatMap(({ symbol, name }) => {
      const priceUsd = prices[tickerOf(symbol)]
      return priceUsd ? [{ symbol: testSymbolOf(symbol), name, priceUsd }] : []
    })
    if (priced.length === 0) throw new Error("no stock has a price: Yahoo or Coinbase did not answer")
    return mostStocks === undefined ? priced : priced.slice(0, mostStocks)
  }
}
