import { PoolsService } from "@/features/market/pools/pools.service";
import type { DexScreenerService } from "@/infrastructure/datasource/dexscreener/dexscreener.service";
import type { PoolQuote } from "@/infrastructure/datasource/datasource.types";
import type { YahooService } from "@/infrastructure/datasource/yahoo/yahoo.service";

const pool = (address: string, price: number, volume24h?: number) =>
  ({
    address,
    price,
    volume24h,
    pair: "0xp",
    dex: "aero",
    quote: "0xq",
  }) as PoolQuote;

const listing = (symbol: string, multiplier?: number) => ({
  source: "coinbase",
  symbol,
  name: symbol,
  address: `0x${symbol.toLowerCase()}`,
  multiplier,
});

function setUp(quotes: PoolQuote[], shares: Record<string, number>) {
  const asked: string[][] = [];
  const yahoo = {
    fetchQuotes: async (tickers: string[]) => {
      asked.push(tickers);
      return Object.fromEntries(
        tickers.flatMap(ticker =>
          ticker in shares ? [[ticker, { price: shares[ticker] }]] : []
        )
      );
    },
  };
  const listings = [listing("HTZc"), listing("NVDAc"), listing("SPLTc", 10)];
  const service = new PoolsService(
    [{ name: "coinbase", listListings: async () => listings }],
    { fetchPoolQuotes: async () => quotes } as unknown as DexScreenerService,
    yahoo as unknown as YahooService
  );
  return { service, asked };
}

describe("which pool prices are believed", () => {
  it("drops one hardly traded and far from its share, and gives the share's worth instead", async () => {
    const { service } = setUp([pool("0xhtzc", 21_327_058, 0.03)], {
      HTZ: 1.03,
    });

    const { pools, standIns } = await service.read(["0xhtzc"]);

    expect(pools).toEqual([]);
    expect(standIns).toEqual(new Map([["0xhtzc", 1.03]]));
  });

  it("keeps one hardly traded that agrees with its share", async () => {
    const quiet = pool("0xhtzc", 1.08, 2);
    const { service } = setUp([quiet], { HTZ: 1.03 });

    const { pools, standIns } = await service.read(["0xhtzc"]);

    expect(pools).toEqual([quiet]);
    expect(standIns.size).toBe(0);
  });

  it("takes a well traded pool's price as the market's, without looking up the share", async () => {
    const busy = pool("0xnvdac", 150, 2_000_000);
    const { service, asked } = setUp([busy], { NVDA: 127 });

    expect(await service.readPools(["0xnvdac"])).toEqual([busy]);
    expect(asked).toEqual([]);
  });

  it("counts the shares a token stands for", async () => {
    const split = pool("0xspltc", 100);
    const { service } = setUp([split], { SPLT: 10 });

    expect(await service.readPools(["0xspltc"])).toEqual([split]);
  });

  it("leaves a pool as it is when the share can't be priced", async () => {
    const unknown = pool("0xhtzc", 500);
    const { service } = setUp([unknown], {});

    expect(await service.readPools(["0xhtzc"])).toEqual([unknown]);
  });
});
