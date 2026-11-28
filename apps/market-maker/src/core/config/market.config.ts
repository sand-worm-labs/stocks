import { zeroAddress, type Address, type Hex } from "viem"
import { z } from "zod"
import { addressSchema, bytes32Schema } from "../../common/address.js"

// "true" or "false" in the environment, a boolean in the code
export function flag(fallback: "true" | "false") {
  return z
    .enum(["true", "false"])
    .default(fallback)
    .transform((value) => value === "true")
}

export function runMode(isDryRun: boolean): string {
  return isDryRun ? "dry run, nothing is sent" : "live"
}

// Our own market on Base Sepolia: a pool for each stock, funded with test USDC and test stock, that trades move and a keeper trades back to the real price.
// It reads no mainnet and asks no API.
const configSchema = z.object({
  TESTNET_RPC_URL: z.string().url(),
  MARKET_MAKER_PRIVATE_KEY: bytes32Schema.optional(),
  DRY_RUN: flag("true"),
  // What `apps/contracts` deployed; the account whose key this is owns all four, so it can make stocks and pools and mint the funds. A simulation deploys its own.
  FAUCET_ADDRESS: addressSchema.optional(),
  TEST_USDC_ADDRESS: addressSchema.optional(),
  STOCK_POOL_FACTORY_ADDRESS: addressSchema.optional(),
  STOCK_ROUTER_ADDRESS: addressSchema.optional(),
  // The compiled contracts (forge's `out` folder), which a simulation deploys from
  CONTRACTS_OUT: z.string().default("../contracts/out"),
  MARKET_FILE: z.string().default("market.json"),
  PRICE_OVERRIDES_FILE: z.string().default("price-overrides.json"),
  // Only the first this many stocks get a pool: a small market to try, or to pay for when there is little ETH. All of them without it.
  MAX_STOCKS: z.coerce.number().int().positive().optional(),
  // How deep every pool is, in dollars. The USDC and the stock are minted, so a deep pool costs nothing but the gas to mint it.
  DEPTH_USD: z.coerce.number().positive().default(100_000),
  // How many transactions are sent at once, without waiting for one before the next
  CREATE_BATCH_SIZE: z.coerce.number().int().positive().max(200).default(25),
  TICK_SPACING: z.coerce.number().int().positive().default(10),
  FEE_BPS: z.coerce.number().int().min(0).max(1000).default(5),
  // Share prices are asked for at most once in five minutes, so looking more often finds nothing new
  KEEP_POLL_SECONDS: z.coerce.number().int().positive().default(10),
  // A pool further than this from the price (1 tick is 0.01%) is traded back to it
  KEEP_MIN_TICK_MOVE: z.coerce.number().int().positive().default(10),
  // A pool is traded back to its price in a random number of trades, from this many to this many, each moving the price a random share of the way
  KEEP_MIN_TRADES: z.coerce.number().int().positive().default(1),
  KEEP_MAX_TRADES: z.coerce.number().int().positive().default(6),
  // The keeper is done when the pool is within this many ticks of the price
  KEEP_SETTLE_TICKS: z.coerce.number().int().min(0).default(2),
  // `pnpm market-run`: how often it says how it is doing, where the last report is kept, and how often it looks for stocks that have no pool yet
  REPORT_SECONDS: z.coerce.number().int().positive().default(300),
  REPORT_FILE: z.string().default("market-report.json"),
  CREATE_AGAIN_SECONDS: z.coerce.number().int().positive().default(21_600),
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
  contractsOut: string
  marketFile: string
  overridesFile: string
  mostStocks: number | undefined
  depthUsd: number
  batchSize: number
  tickSpacing: number
  feeBps: number
  pollSeconds: number
  minTickMove: number
  minTrades: number
  maxTrades: number
  settleTicks: number
  checkTolerancePercent: number
  reportSeconds: number
  reportFile: string
  createAgainSeconds: number
}

// `isSimulating` is for a run on a local chain with contracts and a key of its own, which needs neither from the environment
export function readMarketConfig(env: NodeJS.ProcessEnv, { isSimulating = false } = {}): MarketConfig {
  const parsed = configSchema.parse(env)
  const isLive = !parsed.DRY_RUN
  if (isLive && !isSimulating && !parsed.MARKET_MAKER_PRIVATE_KEY) throw new Error("MARKET_MAKER_PRIVATE_KEY is needed when DRY_RUN is false")

  const contracts = {
    FAUCET_ADDRESS: parsed.FAUCET_ADDRESS,
    TEST_USDC_ADDRESS: parsed.TEST_USDC_ADDRESS,
    STOCK_POOL_FACTORY_ADDRESS: parsed.STOCK_POOL_FACTORY_ADDRESS,
    STOCK_ROUTER_ADDRESS: parsed.STOCK_ROUTER_ADDRESS,
  }
  const missing = Object.entries(contracts).flatMap(([name, address]) => (address ? [] : [name]))
  if (missing.length > 0 && !isSimulating) throw new Error(`${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} needed`)

  return {
    testnetRpcUrl: parsed.TESTNET_RPC_URL,
    privateKey: parsed.MARKET_MAKER_PRIVATE_KEY,
    isDryRun: parsed.DRY_RUN,
    faucet: parsed.FAUCET_ADDRESS ?? zeroAddress,
    usdc: parsed.TEST_USDC_ADDRESS ?? zeroAddress,
    poolFactory: parsed.STOCK_POOL_FACTORY_ADDRESS ?? zeroAddress,
    router: parsed.STOCK_ROUTER_ADDRESS ?? zeroAddress,
    contractsOut: parsed.CONTRACTS_OUT,
    marketFile: parsed.MARKET_FILE,
    overridesFile: parsed.PRICE_OVERRIDES_FILE,
    mostStocks: parsed.MAX_STOCKS,
    depthUsd: parsed.DEPTH_USD,
    batchSize: parsed.CREATE_BATCH_SIZE,
    tickSpacing: parsed.TICK_SPACING,
    feeBps: parsed.FEE_BPS,
    pollSeconds: parsed.KEEP_POLL_SECONDS,
    minTickMove: parsed.KEEP_MIN_TICK_MOVE,
    minTrades: Math.min(parsed.KEEP_MIN_TRADES, parsed.KEEP_MAX_TRADES),
    maxTrades: parsed.KEEP_MAX_TRADES,
    settleTicks: parsed.KEEP_SETTLE_TICKS,
    checkTolerancePercent: parsed.CHECK_TOLERANCE_PERCENT,
    reportSeconds: parsed.REPORT_SECONDS,
    reportFile: parsed.REPORT_FILE,
    createAgainSeconds: parsed.CREATE_AGAIN_SECONDS,
  }
}
