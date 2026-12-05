import { z } from "zod";
import { splitIntoBatches } from "../../common/batches.js";
import { sleep } from "../../common/sleep.js";

const COINBASE_STOCKS_URL = "https://api.coinbase.com/v1/tokenized-stocks";

const YAHOO_CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart";

const FETCH_TIMEOUT_MS = 15_000;

// `multiplier` is how many shares one token stands for: 1 mostly, a little more as dividends are added to it, and 8 after an 8-for-1 split
type TokenizedStock = {
  symbol: string;
  name: string;
  multiplier?: number;
  contract_address?: string;
};

const PAGE_SIZE = 500;
const MOST_PAGES = 20;

const pageSchema = z.object({
  tokens: z
    .array(
      z.object({
        symbol: z.string(),
        name: z.string(),
        multiplier: z.number().positive().optional(),
        contract_address: z.string().optional(),
      })
    )
    .default([]),
  next_page_token: z.string().optional(),
});

export async function readTokenizedStocks(
  send: typeof fetch = fetch
): Promise<TokenizedStock[]> {
  const stocks: TokenizedStock[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < MOST_PAGES; page++) {
    const query = new URLSearchParams({ page_size: String(PAGE_SIZE) });
    if (pageToken) query.set("page_token", pageToken);

    const response = await send(`${COINBASE_STOCKS_URL}?${query}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(
        `Coinbase's tokenized stocks answered ${response.status}`
      );

    const { tokens, next_page_token: next } = pageSchema.parse(
      await response.json()
    );
    stocks.push(...tokens);
    if (!next) return stocks;
    pageToken = next;
  }
  return stocks;
}

const chartSchema = z.object({
  chart: z.object({
    result: z
      .array(z.object({ meta: z.object({ regularMarketPrice: z.number() }) }))
      .min(1),
  }),
});

const AT_ONCE = 25;
const PAUSE_MS = 100;

export async function readSharePrices(
  tickers: string[],
  send: typeof fetch = fetch
): Promise<Record<string, number>> {
  const prices: Record<string, number> = {};
  for (const batch of splitIntoBatches([...new Set(tickers)], AT_ONCE)) {
    const found = await Promise.all(
      batch.map(ticker => readSharePrice(ticker, send))
    );
    batch.forEach((ticker, index) => {
      const price = found[index];
      if (price !== undefined && price > 0) prices[ticker] = price;
    });
    await sleep(PAUSE_MS);
  }
  return prices;
}

async function readSharePrice(
  ticker: string,
  send: typeof fetch
): Promise<number | undefined> {
  try {
    const url = `${YAHOO_CHART_URL}/${encodeURIComponent(ticker.replace(".", "-"))}?range=1d&interval=1d`;
    const response = await send(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return undefined;
    return chartSchema.parse(await response.json()).chart.result[0]?.meta
      .regularMarketPrice;
  } catch {
    return undefined;
  }
}

// The real tokens' own market on Base mainnet. Only read: nothing is traded there.
const DEXSCREENER_URL = "https://api.dexscreener.com/tokens/v1/base";
// The most addresses it answers about in one request
const PAIRS_AT_ONCE = 30;

const pairsSchema = z.array(
  z.object({
    baseToken: z.object({ address: z.string() }),
    priceUsd: z.string().optional(),
    liquidity: z.object({ usd: z.number().optional() }).optional(),
  })
);

export type TokenMarket = { priceUsd: number; liquidityUsd: number };

type Pair = z.infer<typeof pairsSchema>[number];

async function readPairs(batch: string[], send: typeof fetch): Promise<Pair[]> {
  const response = await send(`${DEXSCREENER_URL}/${batch.join(",")}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`DexScreener answered ${response.status}`);
  return pairsSchema.parse(await response.json());
}

// Keeps the pair as its token's market when it is traded and is the deepest seen
function keepIfDeepest(deepest: Record<string, TokenMarket>, pair: Pair) {
  const address = pair.baseToken.address.toLowerCase();
  const market = {
    priceUsd: Number(pair.priceUsd),
    liquidityUsd: pair.liquidity?.usd ?? 0,
  };
  const isDeeper = market.liquidityUsd > (deepest[address]?.liquidityUsd ?? -1);
  if (market.priceUsd > 0 && isDeeper) deepest[address] = market;
}

// What each token trades at in its deepest pool, by address in lower case. A token nobody trades is left out.
export async function readTokenMarkets(
  addresses: string[],
  send: typeof fetch = fetch
): Promise<Record<string, TokenMarket>> {
  const deepest: Record<string, TokenMarket> = {};
  for (const batch of splitIntoBatches(addresses, PAIRS_AT_ONCE)) {
    for (const pair of await readPairs(batch, send))
      keepIfDeepest(deepest, pair);
    await sleep(PAUSE_MS);
  }
  return deepest;
}
