import { isBuyable } from "@/features/market/stock";
import type { Stock } from "@/features/market/types/market.types";

import { findStocks, type Market } from "./find-stocks";

const MOST_CANDIDATES = 24;
const MOST_PER_TOPIC = 12;

export type PackStock = {
  symbol: string;
  name: string;
  sector?: string;
  industry?: string;
  // The token's contract on Base
  address?: string;
  price?: number;
  // What the deepest pool on Base holds, in USD. Missing when there is no pool there.
  liquidity?: number;
  isBuyable: boolean;
  // Buyable only with test money: there is no pool on Base
  isTestOnly?: boolean;
  isPreIpo: boolean;
  // Why it is here: what in the idea it matches
  why: string;
};

export type PackTopic = {
  // The word in the idea
  term: string;
  // Everything the data calls that, and the part of it that can be bought on Base
  matches: number;
  buyable: number;
};

// What Stocks found for an idea, to hand to whoever researches it: which stocks the idea is about, what can be bought and what cannot, and what the
// market on Base is made of. The research starts from this rather than from nothing.
export type MarketPack = {
  asOf: string;
  universe: { listed: number; buyable: number; preIpo: number };
  topics: PackTopic[];
  candidates: PackStock[];
  // What the stocks are, by sector, so an idea that names nothing can be read against the market as it is
  sectors: { sector: string; buyable: number; listed: number }[];
  notes: string[];
};

const compareLiquidity = (first: Stock, second: Stock) =>
  (second.liquidity ?? 0) - (first.liquidity ?? 0);

function packStock(stock: Stock, why: string): PackStock {
  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    industry: stock.industry,
    address: stock.address,
    price: stock.price,
    liquidity: stock.liquidity,
    isBuyable: isBuyable(stock),
    isTestOnly: stock.isTestOnly,
    isPreIpo: !!stock.preIpo,
    why,
  };
}

/// The stocks to take when an idea names none: the deepest pool of each sector in turn, so what comes out is a spread of the market and not its
/// three most traded names. The same stock is never taken twice.
export function spreadAcrossSectors(stocks: Stock[], count: number): Stock[] {
  const queues = new Map<string, Stock[]>();
  for (const stock of stocks.filter(isBuyable).toSorted(compareLiquidity)) {
    const sector = stock.sector ?? "Unknown";
    queues.set(sector, [...(queues.get(sector) ?? []), stock]);
  }
  // The sector with the deepest pool goes first
  const order = [...queues.values()].toSorted((first, second) =>
    compareLiquidity(first[0]!, second[0]!)
  );
  const taken: Stock[] = [];
  for (let round = 0; taken.length < count; round++) {
    const before = taken.length;
    for (const queue of order) {
      const stock = queue[round];
      if (stock && taken.length < count) taken.push(stock);
    }
    if (taken.length === before) break;
  }
  return taken;
}

function countSectors(stocks: Stock[]) {
  const counts = new Map<string, { buyable: number; listed: number }>();
  for (const stock of stocks) {
    const sector = stock.sector ?? "Not looked up yet";
    const count = counts.get(sector) ?? { buyable: 0, listed: 0 };
    count.listed += 1;
    if (isBuyable(stock)) count.buyable += 1;
    counts.set(sector, count);
  }
  return [...counts]
    .map(([sector, count]) => ({ sector, ...count }))
    .toSorted(
      (first, second) =>
        second.buyable - first.buyable || second.listed - first.listed
    );
}

export function buildMarketPack(
  terms: string[],
  market: Market,
  now = new Date()
): MarketPack {
  const listed = market.stocks;
  const topics: PackTopic[] = [];
  const candidates = new Map<string, PackStock>();

  for (const term of terms) {
    const matches = findStocks(term, market);
    topics.push({
      term,
      matches: matches.length,
      buyable: matches.filter(isBuyable).length,
    });
    // What can be bought comes first, and the deepest pool before a thin one; what cannot be bought is still said, so the research knows it exists
    const first = matches
      .toSorted(
        (first, second) =>
          Number(isBuyable(second)) - Number(isBuyable(first)) ||
          compareLiquidity(first, second)
      )
      .slice(0, MOST_PER_TOPIC);
    for (const stock of first) {
      if (!candidates.has(stock.symbol))
        candidates.set(stock.symbol, packStock(stock, `matches “${term}”`));
    }
  }

  const notes: string[] = [];
  if (!terms.length) {
    for (const stock of spreadAcrossSectors(listed, MOST_CANDIDATES)) {
      candidates.set(
        stock.symbol,
        packStock(
          stock,
          "a spread across the market: the idea names no kind of company"
        )
      );
    }
    notes.push(
      "The idea names no company or kind of company, so these are the deepest pools of each sector in turn."
    );
  }
  for (const { term, matches, buyable } of topics) {
    if (!matches) notes.push(`Nothing listed on Base is “${term}”.`);
    else if (!buyable)
      notes.push(
        `${matches} listed stocks match “${term}”, but none has a pool on Base to buy it in yet.`
      );
  }
  if (!listed.length)
    notes.push(
      "The list of stocks on Base could not be loaded, so nothing was found."
    );

  return {
    asOf: now.toISOString(),
    universe: {
      listed: listed.length,
      buyable: listed.filter(isBuyable).length,
      preIpo: listed.filter(stock => stock.preIpo).length,
    },
    topics,
    candidates: [...candidates.values()].slice(0, MOST_CANDIDATES),
    sectors: countSectors(listed),
    notes,
  };
}
