import { cachedFor } from "../../common/cached.js"
import { readTokenizedStocks, readSharePrices } from "../../infrastructure/market-data/market-data.js"

// A pool's stock is called what the real token is. The faucet takes letters and digits only, so the dot of BRK.Bc goes; a stock is told apart from the real
// token by being on another chain.
export function testSymbolOf(symbol: string): string {
  return symbol.replace(/[^A-Za-z0-9]/g, "")
}

// The faucet refuses a name longer than this many bytes
const MAX_NAME_BYTES = 48

// The real token's name, cut to what the faucet takes; the symbol when the real name is not known
export function testNameOf(companyName: string | undefined, symbol: string): string {
  const name = companyName?.trim()
  if (!name) return symbol
  let fitted = name
  while (Buffer.byteLength(fitted) > MAX_NAME_BYTES) fitted = fitted.slice(0, -1)
  return fitted.trimEnd()
}

// A stock the market gives a pool, and what it is worth
export type StockPrice = {
  // What its pool and token are called here, which is what the real token is
  symbol: string
  name: string
  priceUsd: number
}

export type PriceFeed = () => Promise<StockPrice[]>

export const priceBySymbol = (prices: StockPrice[]): Map<string, number> => new Map(prices.map(({ symbol, priceUsd }) => [symbol, priceUsd]))

// The list of stocks hardly changes, and Yahoo is asked about hundreds of shares, so each is asked about only so often
const STOCKS_KEPT_MS = 10 * 60_000
const PRICES_KEPT_MS = 5 * 60_000

// A tokenized symbol is its share's ticker plus a lowercase "c" (AAPLc)
const tickerOf = (symbol: string) => symbol.replace(/c$/, "")

// Every stock Coinbase has tokenized, with what its share last sold for on Yahoo: the real price of what the token stands for. A stock Yahoo has no price
// for, as one that is not listed on an exchange yet, is left out. What is asked is remembered for a while, so asking often costs little. With `mostStocks`, only
// the first that many are kept.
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
    return mostStocks === undefined ? priced : priced.slice(0, mostStocks)
  }
}
