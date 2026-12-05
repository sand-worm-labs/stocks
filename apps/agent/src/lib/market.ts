import { z } from "zod";

import { MARKET_TIMEOUT_MS, SEARCH_RESULTS } from "../constants";

// The stocks on Base as the API lists them for people and agents (GET /markets/stocks, /markets/summary). Only what the search reads is kept.
const stockSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  sector: z.string().optional(),
  industry: z.string().optional(),
  description: z.string().optional(),
  liquidity: z.number().optional(),
  isBuyable: z.boolean(),
});
const summarySchema = z.object({
  categories: z.array(
    z.object({ label: z.string(), symbols: z.array(z.string()) })
  ),
});

export type MarketStock = z.infer<typeof stockSchema> & {
  categories: string[];
};

/// What a stock found by a search is told to the model as: enough to judge whether it fits the idea, and nothing it can't use
export type FoundStock = {
  symbol: string;
  name: string;
  sector?: string;
  industry?: string;
  about?: string;
  liquidityUsdc?: number;
  categories: string[];
};

const ABOUT_LENGTH = 140;

async function getJson(url: string, token: string, send: typeof fetch) {
  const response = await send(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(MARKET_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`The API answered ${response.status} for ${url}`);
  return response.json() as Promise<unknown>;
}

/// The stocks that can be bought on Base, each with the categories it is in, asked of the API as the person
export async function readMarket(
  apiUrl: string,
  token: string,
  send: typeof fetch = fetch
): Promise<MarketStock[]> {
  const [stocksJson, summaryJson] = await Promise.all([
    getJson(`${apiUrl}/markets/stocks`, token, send),
    getJson(`${apiUrl}/markets/summary`, token, send),
  ]);
  const stocks = z.array(stockSchema).parse(stocksJson);
  const { categories } = summarySchema.parse(summaryJson);

  const getCategoryLabels = (symbol: string) =>
    categories
      .filter(({ symbols }) => symbols.includes(symbol))
      .map(({ label }) => label);
  return stocks
    .filter(({ isBuyable }) => isBuyable)
    .map(stock => ({ ...stock, categories: getCategoryLabels(stock.symbol) }));
}

const splitIntoWords = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word.length > 1);

// How well a stock answers the words searched for. A ticker or a name counts most, a category or sector next, what the company does least.
function scoreOf(stock: MarketStock, words: string[]) {
  const symbol = stock.symbol.toLowerCase();
  const name = stock.name.toLowerCase();
  const grouped = [stock.sector, stock.industry, ...stock.categories]
    .join(" ")
    .toLowerCase();
  const about = (stock.description ?? "").toLowerCase();

  return words.reduce((score, word) => {
    if (symbol === word || symbol === `${word}c`) return score + 10;
    if (name.includes(word)) return score + 5;
    if (grouped.includes(word)) return score + 3;
    if (about.includes(word)) return score + 1;
    return score;
  }, 0);
}

const toFoundStock = (stock: MarketStock): FoundStock => ({
  symbol: stock.symbol,
  name: stock.name,
  sector: stock.sector,
  industry: stock.industry,
  about: stock.description?.slice(0, ABOUT_LENGTH),
  liquidityUsdc: stock.liquidity && Math.round(stock.liquidity),
  categories: stock.categories,
});

/// The stocks on Base that best match a search, best first. The model chooses the words, from what the person meant; this only finds them.
export function searchStocks(
  stocks: MarketStock[],
  query: string
): FoundStock[] {
  const words = splitIntoWords(query);
  return stocks
    .map(stock => ({ stock, score: scoreOf(stock, words) }))
    .filter(({ score }) => score > 0)
    .sort(
      (first, second) =>
        second.score - first.score ||
        (second.stock.liquidity ?? 0) - (first.stock.liquidity ?? 0)
    )
    .slice(0, SEARCH_RESULTS)
    .map(({ stock }) => toFoundStock(stock));
}

/// The sectors and categories on Base, so a model whose search found nothing can search again with words that are there
export function listGroups(stocks: MarketStock[]) {
  const all = stocks.flatMap(({ sector, categories }) => [
    sector,
    ...categories,
  ]);
  return [
    ...new Set(all.filter((group): group is string => Boolean(group))),
  ].sort();
}
