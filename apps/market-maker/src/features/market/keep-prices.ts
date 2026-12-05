import { errorMessage, log } from "../../common/log.js";
import type { MarketConfig } from "../../core/config/market.config.js";
import {
  connectTestnet,
  connectTestnetReader,
} from "../../infrastructure/base-sepolia/testnet-clients.js";
import type {
  Drift,
  KeeperState,
  Plan,
  Reading,
  Trading,
} from "./keeper-types.js";
import { type Market, readOverrides, withOverride } from "./market-files.js";
import { LOG_TICK, STOCK_UNITS, tickOf, USDC_UNITS } from "./pool-math.js";
import {
  findPlansStillApart,
  getReservePrice,
  isFirstToken,
  readReserves,
  rememberFirstTokens,
} from "./pool-readings.js";
import { indexPricesBySymbol, type PriceFeed } from "./prices.js";
import { getTargetRawPrice, splitIntoLegs } from "./swap-to-price.js";
import { tradeBatch } from "./trade-batch.js";

export function createKeeperState(): KeeperState {
  return { token0: new Map(), approved: new Set() };
}

export type Kept = { drifted: number; trades: number };

// One trade series for each pool that has drifted
function planSeries(config: MarketConfig, drifts: Drift[]): Plan[] {
  return drifts.map((drift): Plan => ({
    ...drift,
    legs: splitIntoLegs(
      drift.from,
      drift.toPrice,
      pickRandomBetween(config.minTrades, config.maxTrades)
    ),
  }));
}

async function tradePlans(reading: Reading, plans: Plan[]): Promise<number> {
  const { config } = reading;
  const chain = connectTestnet(config.testnetRpcUrl, config.privateKey);
  const trades = await tradeBack({ ...reading, chain }, plans);
  const stillApart = await findPlansStillApart(reading, plans);
  const settled = plans.length - stillApart.length;
  log(
    `${settled} of ${plans.length} pools are at their price, after ${trades} trades`
  );
  return trades;
}

export async function keepOnce(
  config: MarketConfig,
  markets: Market[],
  state: KeeperState,
  readPrices: PriceFeed
): Promise<Kept> {
  try {
    const reader = connectTestnetReader(config.testnetRpcUrl);
    const reading = { config, reader, state };
    const drifts = await findDrifts(reading, markets, readPrices);
    if (drifts.length === 0) return { drifted: 0, trades: 0 };

    const plans = planSeries(config, drifts);
    log(
      `${plans.length} pools to trade back to their price, in ${findLongestSeries(plans)} batches at most`
    );
    if (config.isDryRun) return { drifted: plans.length, trades: 0 };

    const trades = await tradePlans(reading, plans);
    return { drifted: plans.length, trades };
  } catch (error) {
    log(`round failed: ${errorMessage(error)}`);
    return { drifted: 0, trades: 0 };
  }
}

const findLongestSeries = (plans: Plan[]) =>
  Math.max(...plans.map(({ legs }) => legs.length));

async function tradeBack(trading: Trading, plans: Plan[]): Promise<number> {
  let trades = 0;
  for (let leg = 0; leg < findLongestSeries(plans); leg++) {
    const aims = plans.flatMap(plan => {
      const aim = plan.legs[leg];
      return aim === undefined ? [] : [{ plan, aim }];
    });
    trades += await tradeBatch(trading, aims);
  }

  const loose = await findPlansStillApart(trading, plans);
  if (loose.length === 0) return trades;
  const finalAims = loose.map(plan => ({ plan, aim: plan.toPrice }));
  return trades + (await tradeBatch(trading, finalAims));
}

async function findDrifts(
  reading: Reading,
  markets: Market[],
  readPrices: PriceFeed
): Promise<Drift[]> {
  const pools = await readPools(reading, markets, readPrices);
  return pools.filter(
    ({ from, toPrice }) =>
      Math.abs(tickOf(from) - tickOf(toPrice)) >= reading.config.minTickMove
  );
}

async function readPools(
  { config, reader, state }: Reading,
  markets: Market[],
  readPrices: PriceFeed
): Promise<Drift[]> {
  const prices = indexPricesBySymbol(await readPrices());
  const overrides = await readOverrides(config.overridesFile);
  await rememberFirstTokens(reader, markets, state);
  const reserves = await readReserves(
    reader,
    markets.map(({ pool }) => pool)
  );

  return markets.flatMap((market, index): Drift[] => {
    const priceUsd = prices.get(market.symbol);
    const held = reserves[index];
    if (priceUsd === undefined || !held) return [];

    const isStockToken0 = isFirstToken(state, market);
    const sides = {
      isStockToken0,
      stockUnits: STOCK_UNITS,
      quoteUnits: USDC_UNITS,
    };
    const toPrice = getTargetRawPrice(
      withOverride(priceUsd, market.symbol, overrides),
      sides
    );
    return toPrice === undefined
      ? []
      : [{ market, isStockToken0, from: getReservePrice(held), toPrice }];
  });
}

export async function stirOnce(
  config: MarketConfig,
  markets: Market[],
  state: KeeperState,
  readPrices: PriceFeed
): Promise<number> {
  if (config.isDryRun || config.activityPools === 0) return 0;
  try {
    const reader = connectTestnetReader(config.testnetRpcUrl);
    const reading = { config, reader, state };
    const pools = await readPools(reading, markets, readPrices);
    const aims = pickSome(pools, config.activityPools).map(pool => ({
      plan: { ...pool, legs: [] },
      aim: nudgePrice(pool.toPrice, config.activityMaxTicks),
    }));
    if (aims.length === 0) return 0;

    const chain = connectTestnet(config.testnetRpcUrl, config.privateKey);
    const trades = await tradeBatch({ ...reading, chain }, aims);
    log(`${trades} pools moved a little, to look alive`);
    return trades;
  } catch (error) {
    log(`activity failed: ${errorMessage(error)}`);
    return 0;
  }
}

function nudgePrice(price: number, mostTicks: number): number {
  const ticks =
    pickRandomBetween(1, mostTicks) * (Math.random() < 0.5 ? -1 : 1);
  return price * Math.exp(LOG_TICK * ticks);
}

function pickSome<Item>(items: Item[], count: number): Item[] {
  return [...items].sort(() => Math.random() - 0.5).slice(0, count);
}

function pickRandomBetween(low: number, high: number): number {
  return low + Math.floor(Math.random() * (high - low + 1));
}
