import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { z } from "zod";

import { describeToken } from "./describe-token";
import {
  readDisk,
  writeDisk,
} from "@/infrastructure/datasource/cache/disk-cache";
import {
  COINGECKO_URL,
  MARKET_FETCH,
} from "@/infrastructure/datasource/datasource.constants";
import {
  BaseToken,
  HistoryWindow,
  PricePoint,
} from "@/infrastructure/datasource/datasource.types";
import {
  KeyedCache,
  TtlCache,
} from "@/infrastructure/datasource/cache/ttl-cache";
import { settings } from "@/config/settings";

const PAGE_SIZE = 250;
const MAX_PAGES = 8;
const IDS_PER_REQUEST = 150;
const SERIES_STEP = 6;
const TOKENS_FILE = "tokens";
const RATE_LIMIT_WAIT_MS = 30_000;
const RATE_LIMIT_RETRIES = 5;
const MINUTES = 60_000;
// A free CoinGecko key allows 10,000 calls a month, which asking every minute uses up in days
const PRICES_KEPT_MS = 30 * MINUTES;
const DAY_MS = 24 * 60 * MINUTES;
const DAYS = { day: 1, week: 7, month: 30 } as const;
const MARKETS = "/coins/markets?vs_currency=usd&per_page=250";

const number = z.number().nullable().optional();
const marketsSchema = z.array(
  z.object({
    id: z.string(),
    symbol: z.string(),
    name: z.string(),
    image: z.string().nullish(),
    current_price: number,
    market_cap: number,
    total_volume: number,
    price_change_percentage_1h_in_currency: number,
    price_change_percentage_24h_in_currency: number,
    price_change_percentage_7d_in_currency: number,
    sparkline_in_7d: z.object({ price: z.array(z.number()) }).nullish(),
  })
);
const tokenHistorySchema = z.object({
  prices: z.array(z.tuple([z.number(), z.number()])),
});

const toFraction = (percent?: number | null) =>
  percent == null ? undefined : percent / 100;

@Injectable()
export class CoinGeckoService implements OnModuleInit {
  private readonly tokenCache = new TtlCache<BaseToken[]>(PRICES_KEPT_MS, () =>
    this.loadTokens()
  );
  private readonly historyCache = new KeyedCache<PricePoint[]>(
    PRICES_KEPT_MS,
    key => this.loadHistory(key)
  );
  private readonly ethCache = new TtlCache<number | undefined>(
    PRICES_KEPT_MS,
    () => this.loadEthPrice()
  );

  constructor(@Inject(MARKET_FETCH) private readonly send: typeof fetch) {}

  /// The first list takes half a minute, so it is started when the API starts and not when the first page asks for it
  async onModuleInit() {
    const saved = await readDisk<BaseToken[]>(TOKENS_FILE);
    if (saved) this.tokenCache.keep(saved.value, saved.at);
    void this.fetchTokens();
  }

  /// Every tokenized stock on Base, biggest first. A feed that fails gives the list it last had.
  async fetchTokens(): Promise<BaseToken[]> {
    return (await this.tokenCache.get()) ?? [];
  }

  async fetchTokenHistory(
    tokenId: string,
    window: HistoryWindow
  ): Promise<PricePoint[]> {
    return (await this.historyCache.get(`${window}|${tokenId}`)) ?? [];
  }

  async fetchEthPrice(): Promise<number | undefined> {
    return this.ethCache.get();
  }

  private buildHeaders(): Record<string, string> {
    const key = settings().coingeckoKey;
    return {
      accept: "application/json",
      ...(key ? { "x-cg-demo-api-key": key } : {}),
    };
  }

  private async get<T>(
    path: string,
    schema: z.ZodType<T>,
    retries = RATE_LIMIT_RETRIES
  ): Promise<T> {
    const response = await this.send(`${COINGECKO_URL}${path}`, {
      headers: this.buildHeaders(),
      signal: AbortSignal.timeout(30_000),
    });

    // CoinGecko answers 429 when asked too often; waiting a little and asking again usually works, with no key too
    if (response.status === 429 && retries > 0) {
      await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_WAIT_MS));
      return this.get(path, schema, retries - 1);
    }
    if (!response.ok)
      throw new Error(`Market data answered ${response.status}`);
    return schema.parse(await response.json());
  }

  /// A list that changes once a day, kept in memory and on disk. If the feed fails, the old one is used however old it is.
  private async getDaily<T>(name: string, load: () => Promise<T>): Promise<T> {
    const kept = await readDisk<T>(name);
    if (kept && Date.now() - kept.at < DAY_MS) return kept.value;

    try {
      const value = await load();
      await writeDisk(name, value);
      return value;
    } catch (error) {
      if (kept) return kept.value;
      throw error;
    }
  }

  private getBaseAddresses() {
    return this.getDaily<Record<string, string>>("base-addresses", async () => {
      const response = await this.send(
        `${COINGECKO_URL}/coins/list?include_platform=true`,
        {
          headers: this.buildHeaders(),
          signal: AbortSignal.timeout(30_000),
        }
      );
      if (!response.ok)
        throw new Error(`Market data answered ${response.status}`);

      const addresses: Record<string, string> = {};
      for (const { id, platforms } of (await response.json()) as {
        id: string;
        platforms?: Record<string, string>;
      }[]) {
        if (platforms?.base) addresses[id] = platforms.base;
      }
      return addresses;
    });
  }

  private getTokenIds(addresses: Record<string, string>) {
    return this.getDaily<string[]>("token-ids", async () => {
      const ids: string[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const batch = await this.get(
          `${MARKETS}&category=tokenized-stock&page=${page}`,
          marketsSchema
        );
        ids.push(...batch.map(({ id }) => id));
        if (batch.length < PAGE_SIZE) break;
      }
      return ids.filter(id => addresses[id]);
    });
  }

  private async fetchMarkets(ids: string[]) {
    const chunks = Array.from(
      { length: Math.ceil(ids.length / IDS_PER_REQUEST) },
      (_, i) => ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST)
    );
    // One at a time: CoinGecko refuses a burst, and one refusal loses the whole list
    const coins: z.infer<typeof marketsSchema> = [];
    for (const chunk of chunks) {
      const batch = await this.get(
        `${MARKETS}&ids=${chunk.join(",")}&sparkline=true&price_change_percentage=1h,24h,7d`,
        marketsSchema
      );
      coins.push(...batch);
    }
    return coins;
  }

  private async loadTokens(): Promise<BaseToken[]> {
    const addresses = await this.getBaseAddresses();
    const markets = await this.fetchMarkets(await this.getTokenIds(addresses));

    const tokens = markets
      .filter(coin => addresses[coin.id] && coin.current_price)
      .sort(
        (first, second) => (second.market_cap ?? 0) - (first.market_cap ?? 0)
      )
      .map((coin, i) => ({
        id: coin.id,
        ...describeToken(coin.name, coin.symbol),
        image: coin.image ?? undefined,
        address: addresses[coin.id] ?? "",
        price: coin.current_price ?? 0,
        marketCap: coin.market_cap ?? undefined,
        volume: coin.total_volume ?? undefined,
        rank: i + 1,
        change1h: toFraction(coin.price_change_percentage_1h_in_currency),
        change24h: toFraction(coin.price_change_percentage_24h_in_currency),
        change7d: toFraction(coin.price_change_percentage_7d_in_currency),
        series: (coin.sparkline_in_7d?.price ?? []).filter(
          (_, index) => index % SERIES_STEP === SERIES_STEP - 1
        ),
      }));
    // A list that can't be saved is still a good list
    await writeDisk(TOKENS_FILE, tokens).catch((error: unknown) =>
      console.error("The token list was not saved:", error)
    );
    return tokens;
  }

  // A refusal is thrown, so the cache asks again soon and doesn't keep an empty history for half an hour
  private async loadHistory(key: string): Promise<PricePoint[]> {
    const [window, tokenId = ""] = key.split("|") as [HistoryWindow, string];
    const path = `/coins/${encodeURIComponent(tokenId)}/market_chart?vs_currency=usd&days=${DAYS[window]}`;
    const response = await this.send(`${COINGECKO_URL}${path}`, {
      headers: this.buildHeaders(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`Market data answered ${response.status}`);

    return tokenHistorySchema
      .parse(await response.json())
      .prices.map(([ms, price]) => ({ time: Math.floor(ms / 1000), price }))
      .sort((first, second) => first.time - second.time);
  }

  private async loadEthPrice(): Promise<number | undefined> {
    const response = await this.send(
      `${COINGECKO_URL}/simple/price?ids=ethereum&vs_currencies=usd`,
      {
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (!response.ok)
      throw new Error(`Market data answered ${response.status}`);
    return z
      .object({ ethereum: z.object({ usd: z.number() }) })
      .parse(await response.json()).ethereum.usd;
  }
}
