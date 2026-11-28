import type { Address } from "viem"
import type { StocksApi } from "../../infrastructure/stocks-api/stocks-api.js"
import { readShareQuotes, readStocks } from "../../infrastructure/stocks-api/stocks-api.js"
import { testSymbolOf } from "./stock-names.js"

// A stock the market gives a pool, and what it is worth
export type StockPrice = {
  // What its pool and token are called here, which is what the real token is called
  symbol: string
  name: string | undefined
  // The real token's address on Base, which is how the stock is told from another
  address: Address
  priceUsd: number
  // How deep the real pool is, in dollars, when there is one
  liquidityUsd: number | undefined
}

// The price of the stock's share is the real price of what the token stands for
const tickerOf = (symbol: string) => symbol.replace(/c$/, "")

// Every stock the Stocks API lists with a price: the one the web app shows when it has one, and otherwise the share's own price on Yahoo, so that a stock
// no pool on Base trades still has a price here. A stock with neither is left out.
export async function readStockPrices(api: StocksApi, send: typeof fetch = fetch): Promise<StockPrice[]> {
  const stocks = await readStocks(api, send)
  const unpriced = stocks.filter(({ price }) => !price).map(({ symbol }) => tickerOf(symbol))
  const shares = unpriced.length > 0 ? await readShareQuotes(api, [...new Set(unpriced)], send) : {}

  return stocks.flatMap((stock) => {
    const priceUsd = stock.price || shares[tickerOf(stock.symbol)]
    if (!priceUsd || !stock.address) return []
    return [{ symbol: testSymbolOf(stock.symbol), name: stock.name, address: stock.address as Address, priceUsd, liquidityUsd: stock.liquidity }]
  })
}
