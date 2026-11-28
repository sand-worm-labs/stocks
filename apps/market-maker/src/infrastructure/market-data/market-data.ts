import { z } from "zod"
import { inBatches } from "../../common/batches.js"
import { sleep } from "../../common/sleep.js"

// The stocks Coinbase has tokenized on Base: the list the Base docs point to (docs.base.org/sdks/tokenized-stocks). Public, and needs no key.
const COINBASE_STOCKS_URL = "https://api.coinbase.com/v1/tokenized-stocks"

// Yahoo's chart for a share, which says its last price
const YAHOO_CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart"

const FETCH_TIMEOUT_MS = 15_000

// ------------------------------------------------------------------------------------------------------------------------ the stocks Coinbase has tokenized
type TokenizedStock = { symbol: string; name: string }

const PAGE_SIZE = 500
// A page that never ends is a feed gone wrong, not a list that long
const MOST_PAGES = 20

const pageSchema = z.object({
  tokens: z.array(z.object({ symbol: z.string(), name: z.string() })).default([]),
  next_page_token: z.string().optional(),
})

// Every stock Coinbase has tokenized on Base, by its token's symbol and the company's name. A token is listed before it is minted.
export async function readTokenizedStocks(send: typeof fetch = fetch): Promise<TokenizedStock[]> {
  const stocks: TokenizedStock[] = []
  let pageToken: string | undefined

  for (let page = 0; page < MOST_PAGES; page++) {
    const query = new URLSearchParams({ page_size: String(PAGE_SIZE) })
    if (pageToken) query.set("page_token", pageToken)

    const response = await send(`${COINBASE_STOCKS_URL}?${query}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    if (!response.ok) throw new Error(`Coinbase's tokenized stocks answered ${response.status}`)

    const { tokens, next_page_token: next } = pageSchema.parse(await response.json())
    stocks.push(...tokens)
    if (!next) return stocks
    pageToken = next
  }
  return stocks
}

// ------------------------------------------------------------------------------------------------------------------------ what Yahoo says a share sold for
const chartSchema = z.object({ chart: z.object({ result: z.array(z.object({ meta: z.object({ regularMarketPrice: z.number() }) })).min(1) }) })

// Yahoo refuses a big enough crowd, so shares are looked up a few at a time, with a short pause between. Tried: all 435 came back at 50 at a time with no pause,
// in 7 seconds; this is half of that, to stay clear of its limit. At 5 at a time with a quarter-second pause it took a minute.
const AT_ONCE = 25
const PAUSE_MS = 100

// What each share last sold for, by ticker. A ticker Yahoo does not know, or does not answer for, is left out.
export async function readSharePrices(tickers: string[], send: typeof fetch = fetch): Promise<Record<string, number>> {
  const prices: Record<string, number> = {}
  for (const batch of inBatches([...new Set(tickers)], AT_ONCE)) {
    const found = await Promise.all(batch.map((ticker) => readSharePrice(ticker, send)))
    batch.forEach((ticker, index) => {
      const price = found[index]
      if (price !== undefined && price > 0) prices[ticker] = price
    })
    await sleep(PAUSE_MS)
  }
  return prices
}

async function readSharePrice(ticker: string, send: typeof fetch): Promise<number | undefined> {
  try {
    // Yahoo writes a class share with a dash: BRK-B, where the token says BRK.B
    const url = `${YAHOO_CHART_URL}/${encodeURIComponent(ticker.replace(".", "-"))}?range=1d&interval=1d`
    const response = await send(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    if (!response.ok) return undefined
    return chartSchema.parse(await response.json()).chart.result[0]?.meta.regularMarketPrice
  } catch {
    return undefined
  }
}
