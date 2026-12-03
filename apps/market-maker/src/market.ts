import { log } from "./common/log.js";
import { sleep } from "./common/sleep.js";
import { runMode, readMarketConfig } from "./core/config/market.config.js";
import { checkPrices } from "./features/market/check-prices.js";
import { createMarket } from "./features/market/create-market.js";
import { createKeeperState, keepOnce } from "./features/market/keep-prices.js";
import { readMarkets } from "./features/market/market-files.js";
import { createPriceFeed, type PriceFeed } from "./features/market/prices.js";
import { runMarket } from "./features/market/run-market.js";
import { watchMarket } from "./features/market/watch-market.js";
import { simulateMarket } from "./features/simulate/simulate-market.js";

async function main(): Promise<void> {
  const command = process.argv[2];
  const config = readMarketConfig(process.env, {
    isSimulating: command === "simulate" || command === "watch",
  });
  const readPrices = createPriceFeed(fetch, Date.now, config.mostStocks);

  if (command === "simulate") return simulateMarket(config, readPrices);
  if (command === "create") return createMarket(config, readPrices);
  if (command === "check") {
    const apart = await checkPrices(
      config,
      await readMarkets(config.marketFile),
      readPrices
    );
    if (apart > 0)
      throw new Error(`${apart} pools are not at the price they should be`);
    return;
  }
  if (command === "run") return runMarket(config, readPrices);
  if (command === "watch") return watchMarket(config);
  if (command === "keep") return keep(config, readPrices);
  throw new Error(
    "say what to do: create, keep, run, watch, check or simulate"
  );
}

async function keep(
  config: ReturnType<typeof readMarketConfig>,
  readPrices: PriceFeed
): Promise<void> {
  log(`keeping the pools at their price (${runMode(config.isDryRun)})`);
  const state = createKeeperState();
  while (true) {
    await keepOnce(
      config,
      await readMarkets(config.marketFile),
      state,
      readPrices
    );
    await sleep(config.pollSeconds * 1000);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
