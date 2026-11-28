import { z } from "zod"
import { STOCKS_API_TIMEOUT_MS } from "./stocks-api.constants.js"

// Where the Stocks API is, and the key it shares with the apps that call it for themselves (the web app's server, and this market maker)
export type StocksApi = { url: string; key: string }

// The part of a stock the market maker needs. The API finds every stock and its deepest pool on Base (apps/api, features/market/universe), so the
// market maker does not ask Coinbase or DexScreener itself.
const stocksSchema = z.array(
  z.object({
    symbol: z.string(),
    name: z.string().optional(),
    address: z.string().optional(),
    price: z.number().optional(),
    liquidity: z.number().optional(),
    pool: z.object({ address: z.string(), dex: z.string(), version: z.string().optional(), quote: z.string() }).optional(),
  }),
)


// A share's price on Yahoo, by its ticker: the real price of what a token stands for, where the token has no pool to price it
const quotesSchema = z.record(z.object({ price: z.number() }))

export type ApiStock = z.infer<typeof stocksSchema>[number]

// Every stock on offer, with its token and the deepest pool it trades in
export async function readStocks(api: StocksApi, send: typeof fetch = fetch): Promise<ApiStock[]> {
  return stocksSchema.parse(await get(api, "/market/stocks", send))
}

// The API takes this many tickers at a time
const TICKERS_PER_CALL = 60

// What each share costs, by ticker. A ticker Yahoo does not know is left out.
export async function readShareQuotes(api: StocksApi, tickers: string[], send: typeof fetch = fetch): Promise<Record<string, number>> {
  const prices: Record<string, number> = {}
  for (let start = 0; start < tickers.length; start += TICKERS_PER_CALL) {
    const batch = tickers.slice(start, start + TICKERS_PER_CALL)
    const quotes = quotesSchema.parse(await get(api, `/market/quotes?tickers=${encodeURIComponent(batch.join(","))}`, send))
    for (const [ticker, { price }] of Object.entries(quotes)) prices[ticker] = price
  }
  return prices
}

async function get(api: StocksApi, path: string, send: typeof fetch): Promise<unknown> {
  const response = await send(`${api.url}${path}`, {
    headers: { Authorization: `Bearer ${api.key}` },
    signal: AbortSignal.timeout(STOCKS_API_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`The Stocks API answered ${response.status} for ${path}`)
  return response.json()
}
