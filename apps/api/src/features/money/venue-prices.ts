import type { Stock } from "@/features/market/types/market.types";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import type { Pool, StockChain } from "@/infrastructure/chain/stock-market";
import { positionsOf } from "./ledger";
import { computePoolPrice } from "./swap-quote";

// THE RULE: a holding is worth what it can be sold for, where it is held. A strategy bought from a wallet holds our test market's tokens, so
// only that market's pools price it: never the real token's price on Base, which a test pool can be far from. Pricing it with anything else
// shows a profit or a loss that nobody made. Everything that values a strategy gets its prices here.

// USDC for one whole token, by the app's symbol
export type PoolPrices = Record<string, number>;
// The pools themselves, for what a sale of what is held would get
export type Pools = Record<string, Pool>;

export const toPoolPrices = (pools: Pools): PoolPrices =>
  Object.fromEntries(
    Object.entries(pools).map(([symbol, pool]) => [
      symbol,
      computePoolPrice(pool),
    ])
  );

type Priced = Pick<Stock, "symbol" | "name" | "price">;

// How long a page waits for the chain before it is drawn without these prices
const MOST_WAIT_MS = 6_000;

// The market's tokens are named with letters and digits only: BRK.Bc is BRKBc there
export const marketSymbol = (symbol: string) =>
  symbol.replace(/[^A-Za-z0-9]/g, "");

export const isWalletStrategy = ({
  funding,
}: Pick<StrategyRecord, "funding">) => funding?.mode === "live";

const listHeldSymbols = (record: Pick<StrategyRecord, "ledger">) =>
  positionsOf(record.ledger ?? []).holdings.map(({ symbol }) => symbol);

// Each stock that a wallet's strategy among these holds, once
export const listWalletSymbols = (records: StrategyRecord[]) => [
  ...new Set(records.filter(isWalletStrategy).flatMap(listHeldSymbols)),
];

async function readOne(
  chain: StockChain,
  symbol: string,
  tokens: Awaited<ReturnType<StockChain["tokens"]>>
) {
  const token = tokens.get(marketSymbol(symbol));
  return token ? chain.pool(token) : undefined;
}

// The pools of these stocks. One that can't be read in time is left out: its price is never made up from another market.
export async function readPools(
  chain: StockChain,
  symbols: string[]
): Promise<Pools> {
  if (!symbols.length) return {};
  const read = async () => {
    const tokens = await chain.tokens();
    const found = await Promise.all(
      symbols.map(async symbol => {
        const pool = await readOne(chain, symbol, tokens).catch(
          () => undefined
        );
        return pool ? [[symbol, pool] as const] : [];
      })
    );
    return Object.fromEntries(found.flat());
  };
  let timer: NodeJS.Timeout | undefined;
  const tooLong = new Promise<Pools>(resolve => {
    timer = setTimeout(() => resolve({}), MOST_WAIT_MS);
  });
  return Promise.race([read().catch(() => ({})), tooLong]).finally(() =>
    clearTimeout(timer)
  );
}

export const readPoolPrices = async (chain: StockChain, symbols: string[]) =>
  toPoolPrices(await readPools(chain, symbols));

// The market as this strategy sees it: for a wallet's strategy, what it holds is priced by the pools, and has no price when its pool couldn't
// be read (which leaves it at what was paid). Any other strategy sees the market as it is.
export function priceStocks<T extends Priced>(
  record: StrategyRecord,
  stocks: T[],
  pools: PoolPrices
): (T | Priced)[] {
  if (!isWalletStrategy(record)) return stocks;
  const held = new Set(listHeldSymbols(record));
  const listed = new Set(stocks.map(({ symbol }) => symbol));
  const priced = stocks.map(stock =>
    held.has(stock.symbol) ? { ...stock, price: pools[stock.symbol] } : stock
  );
  const unlisted = [...held]
    .filter(symbol => !listed.has(symbol))
    .map(symbol => ({ symbol, name: symbol, price: pools[symbol] }));
  return [...priced, ...unlisted];
}

// The record with each holding's value set to what it can be sold for. Stored records keep what was paid, so this is done as they are read.
export function toValuedRecord(
  record: StrategyRecord,
  pools: PoolPrices
): StrategyRecord {
  if (!isWalletStrategy(record)) return record;
  const holdings = record.holdings.map(holding => {
    const price = pools[holding.symbol];
    return price === undefined
      ? holding
      : { ...holding, value: holding.units * price };
  });
  return { ...record, holdings };
}
