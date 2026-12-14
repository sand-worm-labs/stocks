import { Inject, Injectable } from "@nestjs/common";

import { underlyingTicker } from "@/features/market/stock";
import { DexScreenerService } from "@/infrastructure/datasource/dexscreener/dexscreener.service";
import type { PoolQuote } from "@/infrastructure/datasource/datasource.types";
import { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";

import {
  LISTING_SOURCES,
  type ListingSource,
} from "../universe/universe.types";
import { isBelievable, isThinlyTraded } from "./believed-pool";

export type BelievedPools = {
  pools: PoolQuote[];
  // By token address: what the shares behind a token are worth, for one whose pool was not believed
  standIns: Map<string, number>;
};

// The one place pool prices are read from, so the stock list and the live ticker never disagree on which to believe
@Injectable()
export class PoolsService {
  constructor(
    @Inject(LISTING_SOURCES) private readonly sources: ListingSource[],
    private readonly dexscreener: DexScreenerService,
    private readonly yahoo: YahooService
  ) {}

  /// The pools alone, for the live ticker
  async readPools(addresses: string[]) {
    const { pools } = await this.read(addresses);
    return pools;
  }

  async read(addresses: string[]): Promise<BelievedPools> {
    const quotes = await this.dexscreener.fetchPoolQuotes(addresses);
    const thin = quotes.filter(isThinlyTraded);
    const worths = await this.readWorths(thin);

    const pools = quotes.filter(quote =>
      isBelievable(quote, worths.get(quote.address))
    );
    const believed = new Set(pools.map(({ address }) => address));
    const standIns = new Map(
      [...worths].filter(([address]) => !believed.has(address))
    );
    return { pools, standIns };
  }

  // What the shares behind each token are worth, for those Yahoo knows. One it doesn't know is left as its pool has it.
  private async readWorths(quotes: PoolQuote[]) {
    if (!quotes.length) return new Map<string, number>();

    const lists = await Promise.all(
      this.sources.map(source => source.listListings())
    );
    const wanted = new Set(quotes.map(({ address }) => address));
    const listings = lists.flat().filter(({ address }) => wanted.has(address));
    const tickers = listings.map(({ symbol }) => underlyingTicker(symbol));
    const shares = await this.yahoo.fetchQuotes(tickers);

    return new Map(
      listings.flatMap(({ address, symbol, multiplier = 1 }) => {
        const share = shares[underlyingTicker(symbol)];
        // A token can stand for more than one share, after a split
        return share ? [[address, share.price * multiplier] as const] : [];
      })
    );
  }
}
