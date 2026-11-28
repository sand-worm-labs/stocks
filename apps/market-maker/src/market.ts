import { log } from "./common/log.js"
import { sleep } from "./common/sleep.js"
import { runMode, readMarketConfig } from "./core/config/market.config.js"
import { checkPrices } from "./features/market/check-prices.js"
import { createMarket } from "./features/market/create-market.js"
import { createKeeperState, keepOnce } from "./features/market/keep-prices.js"
import { readMarkets } from "./features/market/market-files.js"
import { createPriceFeed, type PriceFeed } from "./features/market/prices.js"
import { runMarket } from "./features/market/run-market.js"
import { simulateMarket } from "./features/simulate/simulate-market.js"

// Our own market on Base Sepolia, in five parts:
//   pnpm market-create    gives every stock with a price a pool, funded with minted USDC and stock at its price
//   pnpm market-keep      trades each pool back to the stock's real price whenever it drifts, for as long as it runs
//   pnpm market-run       does both, for good, and says how it is doing every few minutes (pnpm market-forever starts it again if it ever stops)
//   pnpm market-check     says whether each pool quotes the price it should
//   pnpm market-simulate  does all of it on a chain of its own, and says what it would cost on Base Sepolia, before a real run
// Prices are the real prices of the shares the tokens stand for, from Yahoo, and the stocks are the ones Coinbase has tokenized. No API and no mainnet is read.
async function main(): Promise<void> {
  const command = process.argv[2]
  const config = readMarketConfig(process.env, { isSimulating: command === "simulate" })
  const readPrices = createPriceFeed(fetch, Date.now, config.mostStocks)

  if (command === "simulate") return simulateMarket(config, readPrices)
  if (command === "create") return createMarket(config, readPrices)
  if (command === "check") {
    const apart = await checkPrices(config, await readMarkets(config.marketFile), readPrices)
    if (apart > 0) throw new Error(`${apart} pools are not at the price they should be`)
    return
  }
  if (command === "run") return runMarket(config, readPrices)
  if (command === "keep") return keep(config, readPrices)
  throw new Error("say what to do: create, keep, run, check or simulate")
}

async function keep(config: ReturnType<typeof readMarketConfig>, readPrices: PriceFeed): Promise<void> {
  log(`keeping the pools at their price (${runMode(config.isDryRun)})`)
  const state = createKeeperState()
  while (true) {
    // Read each round, so a stock given a pool while this runs is picked up
    await keepOnce(config, await readMarkets(config.marketFile), state, readPrices)
    await sleep(config.pollSeconds * 1000)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
