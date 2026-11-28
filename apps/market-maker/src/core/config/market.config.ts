import type { Address, Hex } from "viem"
import { z } from "zod"
import { addressSchema, bytes32Schema } from "../../common/hex.schema.js"
import type { StocksApi } from "../../infrastructure/stocks-api/stocks-api.js"
import { flag, requireStocksApi, stocksApiEnvSchema, stocksApiOf } from "./env.js"

// Our own market on Base Sepolia: a pool for each stock, funded with test USDC and test stock, that trades move and a keeper trades back to the real price.
// It reads no mainnet.
const configSchema = stocksApiEnvSchema.extend({
  TESTNET_RPC_URL: z.string().url(),
  MARKET_MAKER_PRIVATE_KEY: bytes32Schema.optional(),
  DRY_RUN: flag("true"),
  // What `apps/contracts` deployed; the account whose key this is owns all four, so it can make stocks and pools and mint the funds
  FAUCET_ADDRESS: addressSchema,
  TEST_USDC_ADDRESS: addressSchema,
  STOCK_POOL_FACTORY_ADDRESS: addressSchema,
  STOCK_ROUTER_ADDRESS: addressSchema,
  SALTS_FILE: z.string().default("vanity-salts.json"),
  MARKET_FILE: z.string().default("market.json"),
  PRICE_OVERRIDES_FILE: z.string().default("price-overrides.json"),
  // No pool is shallower than this, in dollars. The USDC and the stock are minted, so a deep pool costs nothing but the gas to mint it.
  MIN_DEPTH_USD: z.coerce.number().positive().default(100_000),
  // How many transactions are sent at once, without waiting for one before the next
  CREATE_BATCH_SIZE: z.coerce.number().int().positive().max(200).default(25),
  TICK_SPACING: z.coerce.number().int().positive().default(10),
  FEE_BPS: z.coerce.number().int().min(0).max(1000).default(5),
  // The Stocks API refreshes its prices every 10 to 60 seconds, so looking more often finds nothing new
  KEEP_POLL_SECONDS: z.coerce.number().int().positive().default(10),
  // A pool further than this from the price (1 tick is 0.01%) is traded back to it
  KEEP_MIN_TICK_MOVE: z.coerce.number().int().positive().default(10),
  // A pool is traded back to its price in a random number of trades, from this many to this many, each moving the price a random share of the way
  KEEP_MIN_TRADES: z.coerce.number().int().positive().default(1),
  KEEP_MAX_TRADES: z.coerce.number().int().positive().default(6),
  // The keeper is done when the pool is within this many ticks of the price
  KEEP_SETTLE_TICKS: z.coerce.number().int().min(0).default(2),
  // How far a pool's price may be from the real one before `pnpm market-check` says so
  CHECK_TOLERANCE_PERCENT: z.coerce.number().positive().default(0.5),
})

export type MarketConfig = {
  testnetRpcUrl: string
  privateKey: Hex | undefined
  isDryRun: boolean
  faucet: Address
  usdc: Address
  poolFactory: Address
  router: Address
  saltsFile: string
  marketFile: string
  overridesFile: string
  minDepthUsd: number
  batchSize: number
  tickSpacing: number
  feeBps: number
  pollSeconds: number
  minTickMove: number
  minTrades: number
  maxTrades: number
  settleTicks: number
  checkTolerancePercent: number
  stocksApi: StocksApi
}

export function readMarketConfig(env: NodeJS.ProcessEnv): MarketConfig {
  const parsed = configSchema.parse(env)
  const isLive = !parsed.DRY_RUN
  if (isLive && !parsed.MARKET_MAKER_PRIVATE_KEY) throw new Error("MARKET_MAKER_PRIVATE_KEY is needed when DRY_RUN is false")

  return {
    testnetRpcUrl: parsed.TESTNET_RPC_URL,
    privateKey: parsed.MARKET_MAKER_PRIVATE_KEY,
    isDryRun: parsed.DRY_RUN,
    faucet: parsed.FAUCET_ADDRESS,
    usdc: parsed.TEST_USDC_ADDRESS,
    poolFactory: parsed.STOCK_POOL_FACTORY_ADDRESS,
    router: parsed.STOCK_ROUTER_ADDRESS,
    saltsFile: parsed.SALTS_FILE,
    marketFile: parsed.MARKET_FILE,
    overridesFile: parsed.PRICE_OVERRIDES_FILE,
    minDepthUsd: parsed.MIN_DEPTH_USD,
    batchSize: parsed.CREATE_BATCH_SIZE,
    tickSpacing: parsed.TICK_SPACING,
    feeBps: parsed.FEE_BPS,
    pollSeconds: parsed.KEEP_POLL_SECONDS,
    minTickMove: parsed.KEEP_MIN_TICK_MOVE,
    minTrades: Math.min(parsed.KEEP_MIN_TRADES, parsed.KEEP_MAX_TRADES),
    maxTrades: parsed.KEEP_MAX_TRADES,
    settleTicks: parsed.KEEP_SETTLE_TICKS,
    checkTolerancePercent: parsed.CHECK_TOLERANCE_PERCENT,
    stocksApi: requireStocksApi(stocksApiOf(parsed)),
  }
}
