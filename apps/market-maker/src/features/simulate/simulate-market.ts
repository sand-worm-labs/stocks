import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatEther, type Hex, type PublicClient } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { splitIntoBatches } from "../../common/batches.js";
import { log } from "../../common/log.js";
import type { MarketConfig } from "../../core/config/market.config.js";
import {
  connectTestnet,
  connectTestnetReader,
} from "../../infrastructure/base-sepolia/testnet-clients.js";
import { MULTICALL3 } from "../../infrastructure/multicall.js";
import { checkPrices } from "../market/check-prices.js";
import { createMarket } from "../market/create-market.js";
import { createKeeperState, keepOnce } from "../market/keep-prices.js";
import { readMarkets } from "../market/market-files.js";
import type { PriceFeed } from "../market/prices.js";
import { deployContracts } from "./deploy-contracts.js";
import { startLocalChain, type LocalChain } from "./local-chain.js";

type Phase = { name: string; transactions: number; gas: bigint };

const EVERY_NTH_POOL = 3;
const LARGEST_MOVE = 0.2;
const BLOCKS_AT_ONCE = 50;

type RealChain = { gasPrice: bigint; multicall: Hex };

// What the local chain copies from the real one: its gas price and the contract reads are batched through
async function readRealChain(config: MarketConfig): Promise<RealChain> {
  const real = connectTestnetReader(config.testnetRpcUrl);
  const gasPrice = await real.getGasPrice();
  const multicall = await real.getCode({ address: MULTICALL3 });
  if (!multicall) throw new Error("Multicall3 is not on the chain asked for");
  log(
    `simulating on a local chain, at the gas price of ${config.testnetRpcUrl} (${formatGwei(gasPrice)} gwei)`
  );
  return { gasPrice, multicall };
}

// A key of its own on the local chain, with the market's contracts deployed by it
async function setUpLocalMarket(
  config: MarketConfig,
  local: LocalChain,
  folder: string,
  phases: Phase[]
): Promise<MarketConfig> {
  const privateKey = generatePrivateKey();
  await local.fund(privateKeyToAccount(privateKey).address);
  const chain = connectTestnet(local.url, privateKey);
  const reader = connectTestnetReader(local.url);
  const contracts = await measure(reader, phases, "deploy the contracts", () =>
    deployContracts(chain, config.contractsOut)
  );
  return {
    ...config,
    ...contracts,
    testnetRpcUrl: local.url,
    privateKey,
    isDryRun: false,
    marketFile: join(folder, "market.json"),
    overridesFile: join(folder, "overrides.json"),
  };
}

// Makes the market, pushes some prices away, lets the keeper trade them back, and counts what each step cost
async function runPhases(
  config: MarketConfig,
  readPrices: PriceFeed,
  phases: Phase[]
) {
  const reader = connectTestnetReader(config.testnetRpcUrl);
  await measure(
    reader,
    phases,
    "make every stock and pool, and fund them",
    () => createMarket(config, readPrices)
  );
  const markets = await readMarkets(config.marketFile);
  const countApart = () =>
    checkPrices(config, markets, readPrices, () => undefined);
  const apartAtFirst = await countApart();

  const symbols = markets.map(({ symbol }) => symbol);
  const moved = await moveSomePools(config, symbols);
  await measure(
    reader,
    phases,
    `trade ${moved} drifted pools back to their price`,
    () => keepOnce(config, markets, createKeeperState(), readPrices)
  );
  const apartAtLast = await countApart();
  return { pools: markets.length, apartAtFirst, moved, apartAtLast };
}

export async function simulateMarket(
  config: MarketConfig,
  readPrices: PriceFeed
): Promise<void> {
  const { gasPrice, multicall } = await readRealChain(config);
  const local = await startLocalChain(gasPrice);
  const folder = await mkdtemp(join(tmpdir(), "market-simulation-"));
  try {
    await local.copyContract(MULTICALL3, multicall);
    const phases: Phase[] = [];
    const simulated = await setUpLocalMarket(config, local, folder, phases);
    const outcome = await runPhases(simulated, readPrices, phases);
    report(phases, gasPrice, outcome);
  } finally {
    local.stop();
    await rm(folder, { recursive: true, force: true });
  }
}

async function moveSomePools(
  config: MarketConfig,
  symbols: string[]
): Promise<number> {
  const moved = symbols.filter((_, index) => index % EVERY_NTH_POOL === 0);
  const overrides = Object.fromEntries(
    moved.map(symbol => [symbol, 1 + (Math.random() * 2 - 1) * LARGEST_MOVE])
  );
  await writeFile(config.overridesFile, JSON.stringify(overrides));
  return moved.length;
}

async function measure<Result>(
  reader: PublicClient,
  phases: Phase[],
  name: string,
  work: () => Promise<Result>
): Promise<Result> {
  const before = await reader.getBlockNumber();
  const result = await work();
  const after = await reader.getBlockNumber();
  phases.push({ name, ...(await readGasSpent(reader, before + 1n, after)) });
  return result;
}

async function readGasSpent(
  reader: PublicClient,
  from: bigint,
  to: bigint
): Promise<{ transactions: number; gas: bigint }> {
  const numbers: bigint[] = [];
  for (let block = from; block <= to; block++) numbers.push(block);

  let transactions = 0;
  let gas = 0n;
  for (const batch of splitIntoBatches(numbers, BLOCKS_AT_ONCE)) {
    const blocks = await Promise.all(
      batch.map(blockNumber => reader.getBlock({ blockNumber }))
    );
    for (const block of blocks) {
      transactions += block.transactions.length;
      gas += block.gasUsed;
    }
  }
  return { transactions, gas };
}

const formatGwei = (wei: bigint) => (Number(wei) / 1e9).toFixed(4);

function formatGasCost(gas: bigint, gasPrice: bigint): string {
  return formatEther(gas * gasPrice);
}

type Outcome = Awaited<ReturnType<typeof runPhases>>;

// One line of the table of what each step cost
function formatRow(
  { name, transactions, gas }: Phase,
  gasPrice: bigint
): string {
  const cost = formatGasCost(gas, gasPrice).slice(0, 10);
  return `${name.padEnd(54)}${transactions.toLocaleString().padStart(14)}${gas.toLocaleString().padStart(16)}${cost.padStart(16)}`;
}

function report(phases: Phase[], gasPrice: bigint, outcome: Outcome): void {
  const total = {
    name: "all of it",
    gas: phases.reduce((sum, phase) => sum + phase.gas, 0n),
    transactions: phases.reduce((sum, phase) => sum + phase.transactions, 0),
  };
  log("");
  log(
    `${"what it did".padEnd(54)}${"transactions".padStart(14)}${"gas".padStart(16)}${"ETH to pay".padStart(16)}`
  );
  for (const phase of [...phases, total]) log(formatRow(phase, gasPrice));
  log("");
  const { pools, apartAtFirst, moved, apartAtLast } = outcome;
  log(
    `${pools} pools; ${apartAtFirst} of them off their price when made; ${moved} moved away on purpose; ${apartAtLast} off their price after the keeper traded them back`
  );
}
