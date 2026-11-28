import { maxUint256, type Address } from "viem"
import { errorMessage, log } from "../../common/log.js"
import type { MarketConfig } from "../../core/config/market.config.js"
import { MULTICALL3 } from "../../infrastructure/base-mainnet/base-mainnet.constants.js"
import { send } from "../../infrastructure/base-sepolia/send.js"
import { faucetAbi, routerAbi, stockPoolAbi, tokenAbi } from "../../infrastructure/base-sepolia/testnet.abis.js"
import { connectTestnet, connectTestnetReader, type Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js"
import { STOCK_DECIMALS, USDC_DECIMALS } from "./seed.js"
import type { Market } from "./market-file.js"
import { readOverrides, withOverride } from "./overrides.js"
import { readStockPrices } from "./prices.js"
import { tickOf } from "./price-state.js"
import { legsToward, swapToPrice, targetRawPrice } from "./swap-to-price.js"

type Reader = ReturnType<typeof connectTestnetReader>

// What the keeper remembers from one round to the next: which token each pool calls its first, and which tokens the router may already spend
export type KeeperState = { token0: Map<Address, Address>; approved: Set<Address> }

export function createKeeperState(): KeeperState {
  return { token0: new Map(), approved: new Set() }
}

// A pool that has drifted from its price: the price it should be at, as the pool holds it
type Drift = { market: Market; isStockToken0: boolean; toPrice: number }

// One look at the real prices, and for each pool that has drifted a series of real trades, each moving the price a step, until the pool matches. A network
// blip or a failed trade must not end the keeper; the next round tries again.
export async function keepOnce(config: MarketConfig, markets: Market[], state: KeeperState): Promise<void> {
  try {
    const reader = connectTestnetReader(config.testnetRpcUrl)
    const drifts = await findDrifts(config, reader, markets, state)
    if (drifts.length === 0) {
      log("every pool is at its price")
      return
    }

    log(`${drifts.length} pools to trade back to their price`)
    if (config.isDryRun) return
    const chain = connectTestnet(config.testnetRpcUrl, config.privateKey)
    for (const drift of drifts) await tradeUntilMatched(chain, reader, config, drift, state)
  } catch (error) {
    log(`round failed: ${errorMessage(error)}`)
  }
}

async function findDrifts(config: MarketConfig, reader: Reader, markets: Market[], state: KeeperState): Promise<Drift[]> {
  const prices = new Map((await readStockPrices(config.stocksApi)).map((price) => [price.symbol, price.priceUsd]))
  const overrides = await readOverrides(config.overridesFile)
  await rememberFirstTokens(reader, markets, state)
  const reserves = await readReserves(reader, markets.map(({ pool }) => pool))

  const drifts: Drift[] = []
  markets.forEach((market, index) => {
    const priceUsd = prices.get(market.symbol)
    const held = reserves[index]
    if (priceUsd === undefined || !held) return

    const isStockToken0 = isFirstToken(state, market)
    const sides = { isStockToken0, stockUnits: STOCK_DECIMALS, quoteUnits: USDC_DECIMALS }
    const toPrice = targetRawPrice(withOverride(priceUsd, market.symbol, overrides), sides)
    if (toPrice === undefined) return

    const ticksApart = Math.abs(tickOf(priceHeld(held)) - tickOf(toPrice))
    if (ticksApart >= config.minTickMove) drifts.push({ market, isStockToken0, toPrice })
  })
  return drifts
}

type Held = { reserve0: bigint; reserve1: bigint }

// What each pool holds, in one request. A pool with nothing in it, or that does not answer, has no price to keep.
async function readReserves(reader: Reader, pools: Address[]): Promise<(Held | undefined)[]> {
  const results = await reader.multicall({
    multicallAddress: MULTICALL3,
    allowFailure: true,
    contracts: pools.map((address) => ({ address, abi: stockPoolAbi, functionName: "reserves" as const })),
  })
  return results.map((result) => {
    if (result.status !== "success") return undefined
    const [reserve0, reserve1] = result.result
    return reserve0 > 0n && reserve1 > 0n ? { reserve0, reserve1 } : undefined
  })
}

const priceHeld = ({ reserve0, reserve1 }: Held) => Number(reserve1) / Number(reserve0)

const isFirstToken = (state: KeeperState, market: Market) => state.token0.get(market.pool)?.toLowerCase() === market.stock.toLowerCase()

// A pool's tokens never change, so it is asked once which one is its first
async function rememberFirstTokens(reader: Reader, markets: Market[], state: KeeperState): Promise<void> {
  for (const { pool } of markets) {
    if (state.token0.has(pool)) continue
    state.token0.set(pool, await reader.readContract({ address: pool, abi: stockPoolAbi, functionName: "token0" }))
  }
}

// How many trades it takes to settle a pool is chosen at random, from KEEP_MIN_TRADES to KEEP_MAX_TRADES, so that a price does not move the same way every
// time: the move is cut into that many legs of random sizes, the pool is read again before each, and the last leg aims at the price itself. A leg that has
// nothing to do, because the pool is already there, is left out; and if rounding or someone else's trade leaves the pool a few ticks off, one more trade settles it.
async function tradeUntilMatched(chain: Testnet, reader: Reader, config: MarketConfig, drift: Drift, state: KeeperState): Promise<void> {
  const { market, isStockToken0, toPrice } = drift
  const started = await priceOf(reader, market)
  const count = randomBetween(config.minTrades, config.maxTrades)

  let trades = 0
  for (const leg of legsToward(started ?? toPrice, toPrice, count)) {
    if (await makeTrade(chain, reader, config, drift, leg, state)) trades++
  }
  if (!(await isSettled(reader, config, drift)) && (await makeTrade(chain, reader, config, drift, toPrice, state))) trades++

  const ended = await priceOf(reader, market)
  log(`${market.symbol}: ${trades} trades (of ${count} planned), price ${started?.toPrecision(6)} -> ${ended?.toPrecision(6)} (aim ${toPrice.toPrecision(6)})`)
  void isStockToken0
}

// One trade that takes the pool, as it stands now, to `aim`; false when it is already there
async function makeTrade(chain: Testnet, reader: Reader, config: MarketConfig, drift: Drift, aim: number, state: KeeperState): Promise<boolean> {
  const held = (await readReserves(reader, [drift.market.pool]))[0]
  if (!held) return false
  const swap = swapToPrice({ ...held, feeBps: config.feeBps }, aim)
  if (!swap) return false
  await trade(chain, config, drift.market, drift.isStockToken0, swap, state)
  return true
}

async function priceOf(reader: Reader, market: Market): Promise<number | undefined> {
  const held = (await readReserves(reader, [market.pool]))[0]
  return held ? priceHeld(held) : undefined
}

async function isSettled(reader: Reader, config: MarketConfig, drift: Drift): Promise<boolean> {
  const now = await priceOf(reader, drift.market)
  return now !== undefined && Math.abs(tickOf(now) - tickOf(drift.toPrice)) <= config.settleTicks
}

// A whole number from `low` to `high`, both included
function randomBetween(low: number, high: number): number {
  return low + Math.floor(Math.random() * (high - low + 1))
}

async function trade(
  chain: Testnet,
  config: MarketConfig,
  market: Market,
  isStockToken0: boolean,
  swap: NonNullable<ReturnType<typeof swapToPrice>>,
  state: KeeperState
): Promise<void> {
  const me = chain.wallet.account?.address
  if (!me) throw new Error("the wallet client has no account")

  // The token that goes in is the stock when the stock is the side the swap puts in
  const isStockIn = swap.isToken0In === isStockToken0
  const [tokenIn, tokenOut] = isStockIn ? [market.stock, config.usdc] : [config.usdc, market.stock]

  await haveEnough(chain, config, tokenIn, isStockIn, swap.amountIn, me)
  await letRouterSpend(chain, config, tokenIn, swap.amountIn, state, me)
  const params = {
    tokenIn,
    tokenOut,
    tickSpacing: config.tickSpacing,
    recipient: me,
    deadline: 0n,
    amountIn: swap.amountIn,
    amountOutMinimum: 0n,
    sqrtPriceLimitX96: swap.sqrtPriceLimitX96,
  }
  await send(chain, { address: config.router, abi: routerAbi, functionName: "exactInputSingle", args: [params] })
}

// The keeper is the owner, so what it lacks it mints: the stock from the faucet, and the test USDC
async function haveEnough(chain: Testnet, config: MarketConfig, token: Address, isStock: boolean, amount: bigint, me: Address): Promise<void> {
  const held = await chain.testnet.readContract({ address: token, abi: tokenAbi, functionName: "balanceOf", args: [me] })
  if (held >= amount) return

  const missing = amount * 2n - held
  if (isStock) await send(chain, { address: config.faucet, abi: faucetAbi, functionName: "ownerMint", args: [token, me, missing] })
  else await send(chain, { address: token, abi: tokenAbi, functionName: "mint", args: [me, missing] })
}

async function letRouterSpend(chain: Testnet, config: MarketConfig, token: Address, amount: bigint, state: KeeperState, me: Address): Promise<void> {
  if (state.approved.has(token)) return

  const allowed = await chain.testnet.readContract({ address: token, abi: tokenAbi, functionName: "allowance", args: [me, config.router] })
  if (allowed < amount) await send(chain, { address: token, abi: tokenAbi, functionName: "approve", args: [config.router, maxUint256] })
  state.approved.add(token)
}
