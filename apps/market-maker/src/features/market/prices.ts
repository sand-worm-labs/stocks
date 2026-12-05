import { cacheFor } from "../../common/cached.js";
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

export const indexPricesBySymbol = (
  prices: StockPrice[]
): Map<string, number> =>
  new Map(prices.map(({ symbol, priceUsd }) => [symbol, priceUsd]));

const STOCKS_KEPT_MS = 10 * 60_000;
const PRICES_KEPT_MS = 5 * 60_000;
// The real tokens move all day and all night, and one look at them is cheap
const TOKENS_KEPT_MS = 60_000;

const getTicker = (symbol: string) => symbol.replace(/c$/, "");

type Listed = Awaited<ReturnType<typeof readTokenizedStocks>>[number];
type Quotes = {
  shares: Awaited<ReturnType<typeof readSharePrices>>;
  real: Awaited<ReturnType<typeof readTokenMarkets>>;
};

// One stock with the price its pool should have, or nothing when there is none to trust
function priceStock(listed: Listed, { shares, real }: Quotes): StockPrice[] {
  const { symbol, name, multiplier = 1, contract_address } = listed;
  const share = shares[getTicker(symbol)];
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
  return [{ symbol: testSymbolOf(symbol), name, priceUsd: chosen.priceUsd }];
}

export function createPriceFeed(
  send: typeof fetch = fetch,
  now: () => number = Date.now,
  mostStocks?: number
): PriceFeed {
  const stocks = cacheFor(STOCKS_KEPT_MS, () => readTokenizedStocks(send), now);
  const shares = cacheFor(
    PRICES_KEPT_MS,
    (tickers: string[]) => readSharePrices(tickers, send),
    now
  );
  const markets = cacheFor(
    TOKENS_KEPT_MS,
    (addresses: string[]) => readMarkets(addresses, send),
    now
  );

  return async () => {
    const listed = await stocks();
    const tickers = listed.map(({ symbol }) => getTicker(symbol));
    const sharePrices = await shares([...new Set(tickers)]);
    const addresses = listed.flatMap(({ contract_address }) =>
      contract_address ? [contract_address] : []
    );
    const real = addresses.length ? await markets(addresses) : {};

    const quotes = { shares: sharePrices, real };
    const priced = listed.flatMap(stock => priceStock(stock, quotes));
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
