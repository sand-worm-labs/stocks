import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { formatEther, type PublicClient } from "viem"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { inBatches } from "../../common/batches.js"
import { log } from "../../common/log.js"
import type { MarketConfig } from "../../core/config/market.config.js"
import { connectTestnet, connectTestnetReader } from "../../infrastructure/base-sepolia/testnet-clients.js"
import { MULTICALL3 } from "../../infrastructure/multicall.js"
import { checkPrices } from "../market/check-prices.js"
import { createMarket } from "../market/create-market.js"
import { createKeeperState, keepOnce } from "../market/keep-prices.js"
import { readMarkets } from "../market/market-files.js"
import type { PriceFeed } from "../market/prices.js"
import { deployContracts } from "./deploy-contracts.js"
import { startLocalChain } from "./local-chain.js"

type Phase = { name: string; transactions: number; gas: bigint }

// How much of the market is moved away from its price for the keeper to bring back, and how far: every third pool, by up to a fifth either way
const EVERY_NTH_POOL = 3
const LARGEST_MOVE = 0.2
const BLOCKS_AT_ONCE = 50

// Runs all of it on a chain of its own, which is thrown away after: the contracts are deployed, every stock is given a pool and the pool is funded, the prices
// are checked, some pools are moved off their price and the keeper trades them back, and the prices are checked again. Every transaction is really made, so
// what it says each costs, at the gas price Base Sepolia has now, is what the real run would cost, and a pool that comes out wrong comes out wrong here first.
export async function simulateMarket(config: MarketConfig, readPrices: PriceFeed): Promise<void> {
  const real = connectTestnetReader(config.testnetRpcUrl)
  const gasPrice = await real.getGasPrice()
  const multicall = await real.getCode({ address: MULTICALL3 })
  if (!multicall) throw new Error("Multicall3 is not on the chain asked for")
  log(`simulating on a local chain, at the gas price of ${config.testnetRpcUrl} (${formatGwei(gasPrice)} gwei)`)

  const local = await startLocalChain(gasPrice)
  const folder = await mkdtemp(join(tmpdir(), "market-simulation-"))
  try {
    await local.copyContract(MULTICALL3, multicall)
    const privateKey = generatePrivateKey()
    await local.fund(privateKeyToAccount(privateKey).address)
    const chain = connectTestnet(local.url, privateKey)
    const reader = connectTestnetReader(local.url)

    const phases: Phase[] = []
    const contracts = await measure(reader, phases, "deploy the contracts", () => deployContracts(chain, config.contractsOut))
    const simulated: MarketConfig = { ...config, ...contracts, testnetRpcUrl: local.url, privateKey, isDryRun: false, marketFile: join(folder, "market.json"), overridesFile: join(folder, "overrides.json") }

    await measure(reader, phases, "make every stock and pool, and fund them", () => createMarket(simulated, readPrices))
    const markets = await readMarkets(simulated.marketFile)
    const apartAtFirst = await checkPrices(simulated, markets, readPrices, () => undefined)

    const moved = await moveSomePools(simulated, markets.map(({ symbol }) => symbol))
    await measure(reader, phases, `trade ${moved} drifted pools back to their price`, () => keepOnce(simulated, markets, createKeeperState(), readPrices))
    const apartAtLast = await checkPrices(simulated, markets, readPrices, () => undefined)

    report(phases, gasPrice, markets.length, apartAtFirst, moved, apartAtLast)
  } finally {
    local.stop()
    await rm(folder, { recursive: true, force: true })
  }
}

// Puts a line in the overrides for every third pool, so its price is aimed somewhere else; answers how many
async function moveSomePools(config: MarketConfig, symbols: string[]): Promise<number> {
  const moved = symbols.filter((_, index) => index % EVERY_NTH_POOL === 0)
  const overrides = Object.fromEntries(moved.map((symbol) => [symbol, 1 + (Math.random() * 2 - 1) * LARGEST_MOVE]))
  await writeFile(config.overridesFile, JSON.stringify(overrides))
  return moved.length
}

// The transactions and the gas of the blocks a piece of work made, which a chain that makes a block for each transaction counts exactly
async function measure<Result>(reader: PublicClient, phases: Phase[], name: string, work: () => Promise<Result>): Promise<Result> {
  const before = await reader.getBlockNumber()
  const result = await work()
  const after = await reader.getBlockNumber()
  phases.push({ name, ...(await spentBetween(reader, before + 1n, after)) })
  return result
}

async function spentBetween(reader: PublicClient, from: bigint, to: bigint): Promise<{ transactions: number; gas: bigint }> {
  const numbers: bigint[] = []
  for (let block = from; block <= to; block++) numbers.push(block)

  let transactions = 0
  let gas = 0n
  for (const batch of inBatches(numbers, BLOCKS_AT_ONCE)) {
    const blocks = await Promise.all(batch.map((blockNumber) => reader.getBlock({ blockNumber })))
    for (const block of blocks) {
      transactions += block.transactions.length
      gas += block.gasUsed
    }
  }
  return { transactions, gas }
}

const formatGwei = (wei: bigint) => (Number(wei) / 1e9).toFixed(4)

// What a phase would cost at the gas price: its gas times the price, in ETH
function costOf(gas: bigint, gasPrice: bigint): string {
  return formatEther(gas * gasPrice)
}

function report(phases: Phase[], gasPrice: bigint, pools: number, apartAtFirst: number, moved: number, apartAtLast: number): void {
  log("")
  log(`${"what it did".padEnd(54)}${"transactions".padStart(14)}${"gas".padStart(16)}${"ETH to pay".padStart(16)}`)
  for (const { name, transactions, gas } of phases) {
    log(`${name.padEnd(54)}${transactions.toLocaleString().padStart(14)}${gas.toLocaleString().padStart(16)}${costOf(gas, gasPrice).slice(0, 10).padStart(16)}`)
  }
  const gas = phases.reduce((sum, phase) => sum + phase.gas, 0n)
  const transactions = phases.reduce((sum, phase) => sum + phase.transactions, 0)
  log(`${"all of it".padEnd(54)}${transactions.toLocaleString().padStart(14)}${gas.toLocaleString().padStart(16)}${costOf(gas, gasPrice).slice(0, 10).padStart(16)}`)
  log("")
  log(`${pools} pools; ${apartAtFirst} of them off their price when made; ${moved} moved away on purpose; ${apartAtLast} off their price after the keeper traded them back`)
}
