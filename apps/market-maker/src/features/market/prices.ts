import { cachedFor } from "../../common/cached.js";
import { errorMessage, log } from "../../common/log.js";
import {
  readTokenizedStocks,
  readSharePrices,
  readTokenMarkets,
} from "../../infrastructure/market-data/market-data.js";
import { choosePrice } from "./token-price.js";

export function testSymbolOf(symbol: string): string {
  return symbol.replace(/[^A-Za-z0-9]/g, "");
}

const MAX_NAME_BYTES = 48;

export function testNameOf(
  companyName: string | undefined,
  symbol: string
): string {
  const name = companyName?.trim();
  if (!name) return symbol;
  let fitted = name;
  while (Buffer.byteLength(fitted) > MAX_NAME_BYTES)
    fitted = fitted.slice(0, -1);
  return fitted.trimEnd();
}

export type StockPrice = {
  symbol: string;
  name: string;
  priceUsd: number;
};

export type PriceFeed = () => Promise<StockPrice[]>;

export const priceBySymbol = (prices: StockPrice[]): Map<string, number> =>
  new Map(prices.map(({ symbol, priceUsd }) => [symbol, priceUsd]));

const STOCKS_KEPT_MS = 10 * 60_000;
const PRICES_KEPT_MS = 5 * 60_000;
// The real tokens move all day and all night, and one look at them is cheap
const TOKENS_KEPT_MS = 60_000;

const tickerOf = (symbol: string) => symbol.replace(/c$/, "");

export function createPriceFeed(
  send: typeof fetch = fetch,
  now: () => number = Date.now,
  mostStocks?: number
): PriceFeed {
  const stocks = cachedFor(
    STOCKS_KEPT_MS,
    () => readTokenizedStocks(send),
    now
  );
  const shares = cachedFor(
    PRICES_KEPT_MS,
    (tickers: string[]) => readSharePrices(tickers, send),
    now
  );
  const markets = cachedFor(
    TOKENS_KEPT_MS,
    (addresses: string[]) => readMarkets(addresses, send),
    now
  );

  return async () => {
    const listed = await stocks();
    const sharePrices = await shares([
      ...new Set(listed.map(({ symbol }) => tickerOf(symbol))),
    ]);
    const addresses = listed.flatMap(({ contract_address }) =>
      contract_address ? [contract_address] : []
    );
    const real = addresses.length ? await markets(addresses) : {};

    const priced = listed.flatMap(
      ({ symbol, name, multiplier = 1, contract_address }) => {
        const share = sharePrices[tickerOf(symbol)];
        // The pool is of the token, not the share: a token that stands for 8 shares is worth 8 of them
        const fromShare = share === undefined ? undefined : share * multiplier;
        const chosen = choosePrice(
          contract_address ? real[contract_address.toLowerCase()] : undefined,
          fromShare
        );
        if (!chosen) return [];
        if ("doubt" in chosen) {
          log(`${symbol} is left as it is: ${chosen.doubt}`);
          return [];
        }
        return [
          { symbol: testSymbolOf(symbol), name, priceUsd: chosen.priceUsd },
        ];
      }
    );
    if (priced.length === 0)
      throw new Error("no stock has a price: Yahoo or Coinbase did not answer");
    return mostStocks === undefined ? priced : priced.slice(0, mostStocks);
  };
}

// Without the real market's prices the shares still give every stock one, so the pools are kept going, and it is said
async function readMarkets(addresses: string[], send: typeof fetch) {
  try {
    return await readTokenMarkets(addresses, send);
  } catch (error) {
    log(
      `the real tokens' prices couldn't be read, so pools are priced from the shares: ${errorMessage(error)}`
    );
    return {};
  }
}
