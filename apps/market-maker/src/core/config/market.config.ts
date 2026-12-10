import { parseEther, zeroAddress, type Address, type Hex } from "viem";
import { z } from "zod";
import { addressSchema, bytes32Schema } from "../../common/address.js";

export function flag(fallback: "true" | "false") {
  return z
    .enum(["true", "false"])
    .default(fallback)
    .transform(value => value === "true");
}

export function runMode(isDryRun: boolean): string {
  return isDryRun ? "dry run, nothing is sent" : "live";
}

const configSchema = z.object({
  TESTNET_RPC_URL: z.string().url(),
  MARKET_MAKER_PRIVATE_KEY: bytes32Schema.optional(),
  DRY_RUN: flag("true"),
  FAUCET_ADDRESS: addressSchema.optional(),
  TEST_USDC_ADDRESS: addressSchema.optional(),
  STOCK_POOL_FACTORY_ADDRESS: addressSchema.optional(),
  STOCK_ROUTER_ADDRESS: addressSchema.optional(),
  CONTRACTS_OUT: z.string().default("../contracts/out"),
  MARKET_FILE: z.string().default("market.json"),
  PRICE_OVERRIDES_FILE: z.string().default("price-overrides.json"),
  MAX_STOCKS: z.coerce.number().int().positive().optional(),
  DEPTH_MIN_USD: z.coerce.number().positive().default(10_000),
  DEPTH_MAX_USD: z.coerce.number().positive().default(1_000_000),
  CREATE_BATCH_SIZE: z.coerce.number().int().positive().max(200).default(25),
  TICK_SPACING: z.coerce.number().int().positive().default(10),
  FEE_BPS: z.coerce.number().int().min(0).max(1000).default(5),
  KEEP_POLL_SECONDS: z.coerce.number().int().positive().default(10),
  KEEP_MIN_TICK_MOVE: z.coerce.number().int().positive().default(10),
  KEEP_MIN_TRADES: z.coerce.number().int().positive().default(1),
  KEEP_MAX_TRADES: z.coerce.number().int().positive().default(6),
  KEEP_SETTLE_TICKS: z.coerce.number().int().min(0).default(2),
  GAS_RESERVE_ETH: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .default("0.003"),
  REPORT_SECONDS: z.coerce.number().int().positive().default(300),
  REPORT_FILE: z.string().default("market-report.json"),
  CREATE_AGAIN_SECONDS: z.coerce.number().int().positive().default(21_600),
  ACTIVITY_SECONDS: z.coerce.number().int().positive().default(120),
  ACTIVITY_POOLS: z.coerce.number().int().min(0).default(20),
  ACTIVITY_MAX_TICKS: z.coerce.number().int().positive().default(6),
  CHECK_TOLERANCE_PERCENT: z.coerce.number().positive().default(0.5),
});

export type MarketConfig = {
  testnetRpcUrl: string;
  privateKey: Hex | undefined;
  isDryRun: boolean;
  faucet: Address;
  usdc: Address;
  poolFactory: Address;
  router: Address;
  contractsOut: string;
  marketFile: string;
  overridesFile: string;
  mostStocks: number | undefined;
  depthMinUsd: number;
  depthMaxUsd: number;
  batchSize: number;
  tickSpacing: number;
  feeBps: number;
  pollSeconds: number;
  minTickMove: number;
  minTrades: number;
  maxTrades: number;
  settleTicks: number;
  gasReserve: bigint;
  checkTolerancePercent: number;
  reportSeconds: number;
  reportFile: string;
  createAgainSeconds: number;
  activitySeconds: number;
  activityPools: number;
  activityMaxTicks: number;
};

type Env = z.infer<typeof configSchema>;

// The contracts the market is made of. A simulation deploys its own, so it needs none.
function readContracts(parsed: Env, isSimulating: boolean) {
  const contracts = {
    FAUCET_ADDRESS: parsed.FAUCET_ADDRESS,
    TEST_USDC_ADDRESS: parsed.TEST_USDC_ADDRESS,
    STOCK_POOL_FACTORY_ADDRESS: parsed.STOCK_POOL_FACTORY_ADDRESS,
    STOCK_ROUTER_ADDRESS: parsed.STOCK_ROUTER_ADDRESS,
  };
  const missing = Object.entries(contracts).flatMap(([name, address]) =>
    address ? [] : [name]
  );
  if (missing.length > 0 && !isSimulating) {
    const verb = missing.length === 1 ? "is" : "are";
    throw new Error(`${missing.join(", ")} ${verb} needed`);
  }
  return {
    faucet: parsed.FAUCET_ADDRESS ?? zeroAddress,
    usdc: parsed.TEST_USDC_ADDRESS ?? zeroAddress,
    poolFactory: parsed.STOCK_POOL_FACTORY_ADDRESS ?? zeroAddress,
    router: parsed.STOCK_ROUTER_ADDRESS ?? zeroAddress,
  };
}

// How the pools are made
const readPoolSettings = (parsed: Env) => ({
  contractsOut: parsed.CONTRACTS_OUT,
  marketFile: parsed.MARKET_FILE,
  overridesFile: parsed.PRICE_OVERRIDES_FILE,
  mostStocks: parsed.MAX_STOCKS,
  depthMinUsd: Math.min(parsed.DEPTH_MIN_USD, parsed.DEPTH_MAX_USD),
  depthMaxUsd: Math.max(parsed.DEPTH_MIN_USD, parsed.DEPTH_MAX_USD),
  batchSize: parsed.CREATE_BATCH_SIZE,
  tickSpacing: parsed.TICK_SPACING,
  feeBps: parsed.FEE_BPS,
});

// How their prices are kept
const readKeeperSettings = (parsed: Env) => ({
  pollSeconds: parsed.KEEP_POLL_SECONDS,
  minTickMove: parsed.KEEP_MIN_TICK_MOVE,
  minTrades: Math.min(parsed.KEEP_MIN_TRADES, parsed.KEEP_MAX_TRADES),
  maxTrades: parsed.KEEP_MAX_TRADES,
  settleTicks: parsed.KEEP_SETTLE_TICKS,
  gasReserve: parseEther(parsed.GAS_RESERVE_ETH),
});

// How often it reports, and how much it trades just to look alive
const readRunSettings = (parsed: Env) => ({
  checkTolerancePercent: parsed.CHECK_TOLERANCE_PERCENT,
  reportSeconds: parsed.REPORT_SECONDS,
  reportFile: parsed.REPORT_FILE,
  createAgainSeconds: parsed.CREATE_AGAIN_SECONDS,
  activitySeconds: parsed.ACTIVITY_SECONDS,
  activityPools: parsed.ACTIVITY_POOLS,
  activityMaxTicks: Math.max(
    1,
    Math.min(parsed.ACTIVITY_MAX_TICKS, parsed.KEEP_MIN_TICK_MOVE - 1)
  ),
});

export function readMarketConfig(
  env: NodeJS.ProcessEnv,
  { isSimulating = false } = {}
): MarketConfig {
  const parsed = configSchema.parse(env);
  const isLive = !parsed.DRY_RUN;
  if (isLive && !isSimulating && !parsed.MARKET_MAKER_PRIVATE_KEY)
    throw new Error("MARKET_MAKER_PRIVATE_KEY is needed when DRY_RUN is false");

  return {
    testnetRpcUrl: parsed.TESTNET_RPC_URL,
    privateKey: parsed.MARKET_MAKER_PRIVATE_KEY,
    isDryRun: parsed.DRY_RUN,
    ...readContracts(parsed, isSimulating),
    ...readPoolSettings(parsed),
    ...readKeeperSettings(parsed),
    ...readRunSettings(parsed),
  };
}
