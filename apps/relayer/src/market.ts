import { log } from "./common/log.js"
import { runMode } from "./core/config/env.js"
import { readMarketConfig } from "./core/config/market.config.js"
import { checkPrices } from "./features/market/check-prices.js"
import { createMarket } from "./features/market/create-market.js"
import { createKeeperState, keepOnce } from "./features/market/keep-prices.js"
import { readMarkets } from "./features/market/market-file.js"

// Our own market on Base Sepolia, in three parts:
//   pnpm market-create   gives every stock with a price a pool, funded with minted USDC and stock at its price
//   pnpm market-keep     trades each pool back to the stock's real price whenever it drifts, for as long as it runs
//   pnpm market-check    says whether each pool quotes the price it should
// Prices are the web app's, and for a stock no pool on Base prices, its share's price on Yahoo. No mainnet is read.
async function main(): Promise<void> {
  const command = process.argv[2]
  const config = readMarketConfig(process.env)

  if (command === "create") return createMarket(config)
  if (command === "check") {
    const apart = await checkPrices(config, await readMarkets(config.marketFile))
    if (apart > 0) throw new Error(`${apart} pools are not at the price they should be`)
    return
  }
  if (command === "keep") return keep(config)
  throw new Error("say what to do: create, keep or check")
}

async function keep(config: ReturnType<typeof readMarketConfig>): Promise<void> {
  log(`keeping the pools at their price (${runMode(config.isDryRun)})`)
  const state = createKeeperState()
  while (true) {
    // Read each round, so a stock given a pool while this runs is picked up
    await keepOnce(config, await readMarkets(config.marketFile), state)
    await new Promise((resolve) => setTimeout(resolve, config.pollSeconds * 1000))
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
