import { keccak256, toBytes, zeroAddress, type Address } from "viem"
import { log } from "../../common/log.js"
import type { MarketConfig } from "../../core/config/market.config.js"
import { asBigint, readEach, type Read } from "../../infrastructure/multicall.js"
import { type Call, sendInBatches } from "../../infrastructure/base-sepolia/send.js"
import { faucetAbi, stockPoolAbi, stockPoolFactoryAbi, tokenAbi } from "../../infrastructure/base-sepolia/testnet.abis.js"
import { connectTestnet, type Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js"
import { readMarkets, writeMarkets, type Market } from "./market-files.js"
import { type PriceFeed, type StockPrice, testNameOf } from "./prices.js"
import { seedAmounts } from "./pool-math.js"

// What making the pools takes: the wallet, and the contracts it works through
type Chain = Testnet & { config: MarketConfig }

// Gives every stock with a price a test stock and a pool, and pours funds into the pool: USDC and stock, minted, to DEPTH_USD, in the proportion the price says. It works a step at a time for all the stocks together (all the stocks, then all the
// pools, then all the funds), each step sent as a batch without waiting for one transaction before the next, because a stock's steps depend on each other
// but one stock's do not depend on another's. Run it again and it only makes what is missing; a pool that already holds funds is left alone, because
// adding to one side would move its price.
export async function createMarket(config: MarketConfig, readPrices: PriceFeed): Promise<void> {
  const prices = await readPrices()
  log(`${prices.length} stocks with a price`)
  if (config.isDryRun) {
    for (const { symbol, priceUsd } of prices) log(`${symbol.padEnd(8)} $${priceUsd}  depth $${config.depthUsd.toLocaleString()}`)
    return
  }

  const chain: Chain = { ...connectTestnet(config.testnetRpcUrl, config.privateKey), config }

  await makeStocks(chain, prices)
  const stocks = await readStocks(chain, prices)
  const priced = prices.filter(({ symbol }) => stocks.get(symbol))
  log(`${priced.length} of ${prices.length} stocks exist`)

  await makePools(chain, priced, stocks)
  const pools = await readPools(chain, priced, stocks)
  const markets = priced.flatMap(({ symbol }): Market[] => {
    const stock = stocks.get(symbol)
    const pool = pools.get(symbol)
    return stock && pool ? [{ symbol, stock, pool }] : []
  })
  await writeMarkets(config.marketFile, await withEarlierMarkets(config.marketFile, markets))
  log(`${markets.length} stocks have a pool`)

  const funded = await fundPools(chain, priced, markets)
  log(`${funded} pools funded; ${markets.length} pools in ${config.marketFile}`)
}

// A stock that was given a pool before and has no price now keeps its pool in the file
async function withEarlierMarkets(file: string, now: Market[]): Promise<Market[]> {
  const before = await readMarkets(file)
  const symbols = new Set(now.map(({ symbol }) => symbol))
  return [...before.filter(({ symbol }) => !symbols.has(symbol)), ...now]
}

// ------------------------------------------------------------------------------------------------------------------------ the stocks
const hashOf = (symbol: string) => keccak256(toBytes(symbol))

async function makeStocks(chain: Chain, prices: StockPrice[]): Promise<void> {
  const existing = await readStocks(chain, prices)
  const missing = prices.filter(({ symbol }) => !existing.get(symbol))
  log(`${missing.length} stocks to make`)
  const calls = missing.map(({ symbol, name }) => ({
    address: chain.config.faucet,
    abi: faucetAbi,
    functionName: "createStock",
    args: [testNameOf(name, symbol), symbol],
  }))
  await sendInBatches(chain, chain.config.batchSize, calls, "stocks")
}

// The test stock of each symbol, where the faucet has made one
async function readStocks(chain: Chain, prices: StockPrice[]): Promise<Map<string, Address>> {
  const contracts: Read[] = prices.map(({ symbol }) => ({ address: chain.config.faucet, abi: faucetAbi, functionName: "stockBySymbol", args: [hashOf(symbol)] }))
  const found = await readEach(chain.testnet, contracts)
  return mapOf(prices, found)
}

// ------------------------------------------------------------------------------------------------------------------------ the pools
async function makePools(chain: Chain, priced: StockPrice[], stocks: Map<string, Address>): Promise<void> {
  const existing = await readPools(chain, priced, stocks)
  const missing = priced.filter(({ symbol }) => !existing.get(symbol))
  log(`${missing.length} pools to make`)
  const calls = missing.flatMap(({ symbol }): Call[] => {
    const stock = stocks.get(symbol)
    if (!stock) return []
    const args = [stock, chain.config.usdc, chain.config.tickSpacing, chain.config.feeBps]
    return [{ address: chain.config.poolFactory, abi: stockPoolFactoryAbi, functionName: "createPool", args }]
  })
  await sendInBatches(chain, chain.config.batchSize, calls, "pools")
}

async function readPools(chain: Chain, priced: StockPrice[], stocks: Map<string, Address>): Promise<Map<string, Address>> {
  const contracts = priced.map(({ symbol }) => ({
    address: chain.config.poolFactory,
    abi: stockPoolFactoryAbi,
    functionName: "getPool" as const,
    // A stock the faucet does not have is asked about as the zero address, which no pool is made for
    args: [stocks.get(symbol) ?? zeroAddress, chain.config.usdc, chain.config.tickSpacing] as const,
  }))
  const found = await readEach(chain.testnet, contracts)
  return mapOf(priced, found)
}

// ------------------------------------------------------------------------------------------------------------------------ the funds
// The pool's price is the proportion of what it holds, so both sides go in together, at the stock's price; then `sync` writes the first price into its oracle
async function fundPools(chain: Chain, priced: StockPrice[], markets: Market[]): Promise<number> {
  const prices = new Map(priced.map((price) => [price.symbol, price]))
  const held = await readHoldings(chain, markets)
  const needing = markets.flatMap((market, index) => {
    const [usdcHeld, stockHeld] = held[index] ?? [0n, 0n]
    return usdcHeld === 0n || stockHeld === 0n ? [{ market, usdcHeld, stockHeld }] : []
  })
  log(`${needing.length} pools to fund`)

  const mints = needing.flatMap(({ market, usdcHeld, stockHeld }): Call[] => {
    const price = prices.get(market.symbol)
    if (!price) return []
    const seed = seedAmounts(chain.config.depthUsd, price.priceUsd)
    const calls: Call[] = []
    if (seed.usdc > usdcHeld) calls.push({ address: chain.config.usdc, abi: tokenAbi, functionName: "mint", args: [market.pool, seed.usdc - usdcHeld] })
    if (seed.stock > stockHeld) calls.push({ address: chain.config.faucet, abi: faucetAbi, functionName: "ownerMint", args: [market.stock, market.pool, seed.stock - stockHeld] })
    return calls
  })
  await sendInBatches(chain, chain.config.batchSize, mints, "funds")

  const syncs = needing.map(({ market: { pool } }): Call => ({ address: pool, abi: stockPoolAbi, functionName: "sync" }))
  await sendInBatches(chain, chain.config.batchSize, syncs, "oracles")
  return needing.length
}

// What each pool holds of USDC and of its stock
async function readHoldings(chain: Chain, markets: Market[]): Promise<[bigint, bigint][]> {
  const contracts = markets.flatMap(({ stock, pool }) => [
    { address: chain.config.usdc, abi: tokenAbi, functionName: "balanceOf" as const, args: [pool] as const },
    { address: stock, abi: tokenAbi, functionName: "balanceOf" as const, args: [pool] as const },
  ])
  const found = await readEach(chain.testnet, contracts)
  return markets.map((_, index) => [asBigint(found[index * 2]), asBigint(found[index * 2 + 1])])
}

// ------------------------------------------------------------------------------------------------------------------------ sending and reading
// A stock or pool the chain does not have comes back as the zero address, which is no stock and no pool
function mapOf(prices: StockPrice[], found: unknown[]): Map<string, Address> {
  const made = new Map<string, Address>()
  prices.forEach(({ symbol }, index) => {
    const address = found[index]
    if (typeof address === "string" && address !== zeroAddress) made.set(symbol, address as Address)
  })
  return made
}

