import { maxUint256, type Address, type PublicClient } from "viem";
import { isSameAddress } from "../../common/address.js";
import { errorMessage, log } from "../../common/log.js";
import type { MarketConfig } from "../../core/config/market.config.js";
import {
  accountOf,
  type Call,
  sendInBatches,
} from "../../infrastructure/base-sepolia/send.js";
import {
  faucetAbi,
  routerAbi,
  stockPoolAbi,
  tokenAbi,
} from "../../infrastructure/base-sepolia/testnet.abis.js";
import {
  connectTestnet,
  connectTestnetReader,
  type Testnet,
} from "../../infrastructure/base-sepolia/testnet-clients.js";
import { asBigint, readEach } from "../../infrastructure/multicall.js";
import { type Market, readOverrides, withOverride } from "./market-files.js";
import { priceBySymbol, type PriceFeed } from "./prices.js";
import { LOG_TICK, STOCK_UNITS, tickOf, USDC_UNITS } from "./pool-math.js";
import {
  legsToward,
  swapToPrice,
  targetRawPrice,
  type Swap,
} from "./swap-to-price.js";

type KeeperState = { token0: Map<Address, Address>; approved: Set<Address> };

export function createKeeperState(): KeeperState {
  return { token0: new Map(), approved: new Set() };
}

type Held = { reserve0: bigint; reserve1: bigint };

export type Kept = { drifted: number; trades: number };

type Drift = {
  market: Market;
  isStockToken0: boolean;
  from: number;
  toPrice: number;
};

type Plan = Drift & { legs: number[] };

type Goal = { plan: Plan; swap: Swap };

export async function keepOnce(
  config: MarketConfig,
  markets: Market[],
  state: KeeperState,
  readPrices: PriceFeed
): Promise<Kept> {
  try {
    const reader = connectTestnetReader(config.testnetRpcUrl);
    const drifts = await findDrifts(config, reader, markets, state, readPrices);
    if (drifts.length === 0) return { drifted: 0, trades: 0 };

    const plans = drifts.map((drift): Plan => ({
      ...drift,
      legs: legsToward(
        drift.from,
        drift.toPrice,
        randomBetween(config.minTrades, config.maxTrades)
      ),
    }));
    log(
      `${plans.length} pools to trade back to their price, in ${longestSeries(plans)} batches at most`
    );
    if (config.isDryRun) return { drifted: plans.length, trades: 0 };

    const chain = connectTestnet(config.testnetRpcUrl, config.privateKey);
    const trades = await tradeBack(chain, reader, config, plans, state);
    const apart = (await stillApart(reader, config, plans)).length;
    log(
      `${plans.length - apart} of ${plans.length} pools are at their price, after ${trades} trades`
    );
    return { drifted: plans.length, trades };
  } catch (error) {
    log(`round failed: ${errorMessage(error)}`);
    return { drifted: 0, trades: 0 };
  }
}

const longestSeries = (plans: Plan[]) =>
  Math.max(...plans.map(({ legs }) => legs.length));

async function tradeBack(
  chain: Testnet,
  reader: PublicClient,
  config: MarketConfig,
  plans: Plan[],
  state: KeeperState
): Promise<number> {
  let trades = 0;
  for (let leg = 0; leg < longestSeries(plans); leg++) {
    const aims = plans.flatMap(plan => {
      const aim = plan.legs[leg];
      return aim === undefined ? [] : [{ plan, aim }];
    });
    trades += await tradeBatch(chain, reader, config, aims, state);
  }

  const loose = await stillApart(reader, config, plans);
  if (loose.length === 0) return trades;
  return (
    trades +
    (await tradeBatch(
      chain,
      reader,
      config,
      loose.map(plan => ({ plan, aim: plan.toPrice })),
      state
    ))
  );
}

async function findDrifts(
  config: MarketConfig,
  reader: PublicClient,
  markets: Market[],
  state: KeeperState,
  readPrices: PriceFeed
): Promise<Drift[]> {
  const pools = await readPools(config, reader, markets, state, readPrices);
  return pools.filter(
    ({ from, toPrice }) =>
      Math.abs(tickOf(from) - tickOf(toPrice)) >= config.minTickMove
  );
}

async function readPools(
  config: MarketConfig,
  reader: PublicClient,
  markets: Market[],
  state: KeeperState,
  readPrices: PriceFeed
): Promise<Drift[]> {
  const prices = priceBySymbol(await readPrices());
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
    const toPrice = targetRawPrice(
      withOverride(priceUsd, market.symbol, overrides),
      sides
    );
    return toPrice === undefined
      ? []
      : [{ market, isStockToken0, from: priceHeld(held), toPrice }];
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
    const pools = await readPools(config, reader, markets, state, readPrices);
    const aims = someOf(pools, config.activityPools).map(pool => ({
      plan: { ...pool, legs: [] },
      aim: nudged(pool.toPrice, config.activityMaxTicks),
    }));
    if (aims.length === 0) return 0;

    const chain = connectTestnet(config.testnetRpcUrl, config.privateKey);
    const trades = await tradeBatch(chain, reader, config, aims, state);
    log(`${trades} pools moved a little, to look alive`);
    return trades;
  } catch (error) {
    log(`activity failed: ${errorMessage(error)}`);
    return 0;
  }
}

function nudged(price: number, mostTicks: number): number {
  const ticks = randomBetween(1, mostTicks) * (Math.random() < 0.5 ? -1 : 1);
  return price * Math.exp(LOG_TICK * ticks);
}

function someOf<Item>(items: Item[], count: number): Item[] {
  return [...items].sort(() => Math.random() - 0.5).slice(0, count);
}

async function readReserves(
  reader: PublicClient,
  pools: Address[]
): Promise<(Held | undefined)[]> {
  const answers = await readEach(
    reader,
    pools.map(address => ({
      address,
      abi: stockPoolAbi,
      functionName: "reserves",
    }))
  );
  return answers.map(answer => {
    if (!Array.isArray(answer)) return undefined;
    const [reserve0, reserve1] = answer;
    return typeof reserve0 === "bigint" &&
      typeof reserve1 === "bigint" &&
      reserve0 > 0n &&
      reserve1 > 0n
      ? { reserve0, reserve1 }
      : undefined;
  });
}

const priceHeld = ({ reserve0, reserve1 }: Held) =>
  Number(reserve1) / Number(reserve0);

function isFirstToken(state: KeeperState, market: Market): boolean {
  const first = state.token0.get(market.pool);
  return first !== undefined && isSameAddress(first, market.stock);
}

async function rememberFirstTokens(
  reader: PublicClient,
  markets: Market[],
  state: KeeperState
): Promise<void> {
  const unknown = markets.filter(({ pool }) => !state.token0.has(pool));
  const answers = await readEach(
    reader,
    unknown.map(({ pool }) => ({
      address: pool,
      abi: stockPoolAbi,
      functionName: "token0",
    }))
  );
  unknown.forEach(({ pool }, index) => {
    const first = answers[index];
    if (typeof first === "string") state.token0.set(pool, first as Address);
  });
}

async function stillApart(
  reader: PublicClient,
  config: MarketConfig,
  plans: Plan[]
): Promise<Plan[]> {
  const held = await readReserves(
    reader,
    plans.map(({ market }) => market.pool)
  );
  return plans.filter((plan, index) => {
    const now = held[index];
    return (
      now !== undefined &&
      Math.abs(tickOf(priceHeld(now)) - tickOf(plan.toPrice)) >
        config.settleTicks
    );
  });
}

function randomBetween(low: number, high: number): number {
  return low + Math.floor(Math.random() * (high - low + 1));
}

async function tradeBatch(
  chain: Testnet,
  reader: PublicClient,
  config: MarketConfig,
  aims: { plan: Plan; aim: number }[],
  state: KeeperState
): Promise<number> {
  const held = await readReserves(
    reader,
    aims.map(({ plan }) => plan.market.pool)
  );
  const goals = aims.flatMap(({ plan, aim }, index): Goal[] => {
    const reserves = held[index];
    const swap =
      reserves && swapToPrice({ ...reserves, feeBps: config.feeBps }, aim);
    return swap ? [{ plan, swap }] : [];
  });
  if (goals.length === 0) return 0;

  const me = accountOf(chain);
  const needs = needsOf(config, goals);
  await mintWhatIsMissing(chain, reader, config, needs, me);
  await letRouterSpend(chain, reader, config, needs, state, me);

  const calls = goals.map((goal): Call => tradeCall(config, goal, me));
  return sendInBatches(chain, config.batchSize, calls, "trades");
}

type Needs = Map<Address, { amount: bigint; isStock: boolean }>;

function needsOf(config: MarketConfig, goals: Goal[]): Needs {
  const needs: Needs = new Map();
  for (const { plan, swap } of goals) {
    const isStock = isStockIn(plan, swap);
    const token = isStock ? plan.market.stock : config.usdc;
    needs.set(token, {
      amount: (needs.get(token)?.amount ?? 0n) + swap.amountIn,
      isStock,
    });
  }
  return needs;
}

const isStockIn = ({ isStockToken0 }: Plan, { isToken0In }: Swap) =>
  isToken0In === isStockToken0;

function tradeCall(
  config: MarketConfig,
  { plan, swap }: Goal,
  me: Address
): Call {
  const [tokenIn, tokenOut] = isStockIn(plan, swap)
    ? [plan.market.stock, config.usdc]
    : [config.usdc, plan.market.stock];
  const params = {
    tokenIn,
    tokenOut,
    tickSpacing: config.tickSpacing,
    recipient: me,
    deadline: 0n,
    amountIn: swap.amountIn,
    amountOutMinimum: 0n,
    sqrtPriceLimitX96: swap.sqrtPriceLimitX96,
  };
  return {
    address: config.router,
    abi: routerAbi,
    functionName: "exactInputSingle",
    args: [params],
  };
}

async function mintWhatIsMissing(
  chain: Testnet,
  reader: PublicClient,
  config: MarketConfig,
  needs: Needs,
  me: Address
): Promise<void> {
  const tokens = [...needs.keys()];
  const held = await readEach(
    reader,
    tokens.map(address => ({
      address,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: [me],
    }))
  );
  const mints = tokens.flatMap((token, index): Call[] => {
    const need = needs.get(token);
    const have = asBigint(held[index]);
    if (!need || have >= need.amount) return [];
    const missing = need.amount * 2n - have;
    return [
      need.isStock
        ? {
            address: config.faucet,
            abi: faucetAbi,
            functionName: "ownerMint",
            args: [token, me, missing],
          }
        : {
            address: token,
            abi: tokenAbi,
            functionName: "mint",
            args: [me, missing],
          },
    ];
  });
  await sendInBatches(chain, config.batchSize, mints, "mints");
}

async function letRouterSpend(
  chain: Testnet,
  reader: PublicClient,
  config: MarketConfig,
  needs: Needs,
  state: KeeperState,
  me: Address
): Promise<void> {
  const unapproved = [...needs.keys()].filter(
    token => !state.approved.has(token)
  );
  const allowed = await readEach(
    reader,
    unapproved.map(address => ({
      address,
      abi: tokenAbi,
      functionName: "allowance",
      args: [me, config.router],
    }))
  );
  const approvals = unapproved.flatMap((token, index): Call[] => {
    const allowance = allowed[index];
    const needed = needs.get(token)?.amount ?? 0n;
    return typeof allowance === "bigint" && allowance >= needed
      ? []
      : [
          {
            address: token,
            abi: tokenAbi,
            functionName: "approve",
            args: [config.router, maxUint256],
          },
        ];
  });
  await sendInBatches(chain, config.batchSize, approvals, "approvals");
  for (const token of unapproved) state.approved.add(token);
}
