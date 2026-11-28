import type { Address, PublicClient } from "viem"
import { isSameAddress } from "../../common/address.js"
import { log } from "../../common/log.js"
import type { MarketConfig } from "../../core/config/market.config.js"
import { stockPoolAbi } from "../../infrastructure/base-sepolia/testnet.abis.js"
import { connectTestnetReader } from "../../infrastructure/base-sepolia/testnet-clients.js"
import { STOCK_PLACES, USDC_PLACES, depthOf } from "./pool-math.js"
import { type Market, readOverrides, withOverride } from "./market-files.js"
import { priceBySymbol, type PriceFeed } from "./prices.js"

// Says, for each pool, what the stock is worth and what the pool quotes, and how many are further apart than the tolerance. A pool that quotes nothing yet counts.
export async function checkPrices(config: MarketConfig, markets: Market[], readPrices: PriceFeed, say: (line: string) => void = log): Promise<number> {
  const prices = priceBySymbol(await readPrices())
  const overrides = await readOverrides(config.overridesFile)
  const reader = connectTestnetReader(config.testnetRpcUrl)

  let apart = 0
  for (const market of markets) {
    const shown = prices.get(market.symbol)
    if (shown === undefined) {
      say(`${market.symbol.padEnd(8)} no price to compare`)
      continue
    }

    const expected = withOverride(shown, market.symbol, overrides)
    const quoted = await quotedPrice(reader, market)
    if (quoted === undefined) {
      apart++
      say(`${market.symbol.padEnd(8)} worth ${expected}  pool has no price yet`)
      continue
    }
    const differencePercent = ((quoted - expected) / expected) * 100
    const isApart = Math.abs(differencePercent) > config.checkTolerancePercent
    if (isApart) apart++
    say(`${market.symbol.padEnd(8)} worth ${expected}  pool ${quoted.toPrecision(7)}  ${differencePercent.toFixed(3)}%  ${isApart ? "APART" : "same"}`)
  }
  return apart
}

// What a pool's price says one share is worth, in dollars
async function quotedPrice(reader: PublicClient, market: Market): Promise<number | undefined> {
  try {
    const address: Address = market.pool
    const [slot0, liquidity, token0] = await Promise.all([
      reader.readContract({ address, abi: stockPoolAbi, functionName: "slot0" }),
      reader.readContract({ address, abi: stockPoolAbi, functionName: "liquidity" }),
      reader.readContract({ address, abi: stockPoolAbi, functionName: "token0" }),
    ])
    const sides = {
      isStockToken0: isSameAddress(token0, market.stock),
      stockDecimals: STOCK_PLACES,
      quoteDecimals: USDC_PLACES,
    }
    return depthOf({ sqrtPriceX96: slot0[0], liquidity }, sides)?.priceInQuote
  } catch {
    // A pool with nothing in it refuses to quote
    return undefined
  }
}
