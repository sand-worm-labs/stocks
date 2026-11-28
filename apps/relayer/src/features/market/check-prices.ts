import type { Address } from "viem"
import { log } from "../../common/log.js"
import type { MarketConfig } from "../../core/config/market.config.js"
import { stockPoolAbi } from "../../infrastructure/base-sepolia/testnet.abis.js"
import { connectTestnetReader } from "../../infrastructure/base-sepolia/testnet-clients.js"
import { STOCK_DECIMALS, USDC_DECIMALS } from "./seed.js"
import { depthOf } from "../scan/depth.js"
import type { Market } from "./market-file.js"
import { readOverrides, withOverride } from "./overrides.js"
import { readStockPrices } from "./prices.js"

const decimalsOf = (units: number) => Math.round(Math.log10(units))

// Says, for each pool, what the stock is worth and what the pool quotes, and how many are further apart than the tolerance. A pool that quotes nothing yet counts.
export async function checkPrices(config: MarketConfig, markets: Market[]): Promise<number> {
  const prices = new Map((await readStockPrices(config.stocksApi)).map((price) => [price.symbol, price.priceUsd]))
  const overrides = await readOverrides(config.overridesFile)
  const reader = connectTestnetReader(config.testnetRpcUrl)

  let apart = 0
  for (const market of markets) {
    const shown = prices.get(market.symbol)
    if (shown === undefined) {
      log(`${market.symbol.padEnd(8)} no price to compare`)
      continue
    }

    const expected = withOverride(shown, market.symbol, overrides)
    const quoted = await quotedPrice(reader, market)
    if (quoted === undefined) {
      apart++
      log(`${market.symbol.padEnd(8)} worth ${expected}  pool has no price yet`)
      continue
    }
    const differencePercent = ((quoted - expected) / expected) * 100
    const isApart = Math.abs(differencePercent) > config.checkTolerancePercent
    if (isApart) apart++
    log(`${market.symbol.padEnd(8)} worth ${expected}  pool ${quoted.toPrecision(7)}  ${differencePercent.toFixed(3)}%  ${isApart ? "APART" : "same"}`)
  }
  return apart
}

// What a pool's price says one share is worth, in dollars
async function quotedPrice(reader: ReturnType<typeof connectTestnetReader>, market: Market): Promise<number | undefined> {
  try {
    const address: Address = market.pool
    const [slot0, liquidity, token0] = await Promise.all([
      reader.readContract({ address, abi: stockPoolAbi, functionName: "slot0" }),
      reader.readContract({ address, abi: stockPoolAbi, functionName: "liquidity" }),
      reader.readContract({ address, abi: stockPoolAbi, functionName: "token0" }),
    ])
    const sides = {
      isStockToken0: token0.toLowerCase() === market.stock.toLowerCase(),
      stockDecimals: decimalsOf(STOCK_DECIMALS),
      quoteDecimals: decimalsOf(USDC_DECIMALS),
    }
    return depthOf({ sqrtPriceX96: slot0[0], liquidity }, sides)?.priceInQuote
  } catch {
    // A pool with nothing in it refuses to quote
    return undefined
  }
}
