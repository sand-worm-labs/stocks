// Baskets, funds and private vaults on the test market: `setup` deploys and lists the stocks, `keep` runs their rounds and trades, `once` does
// one pass of that and stops
import { readFile } from "node:fs/promises";
import { z } from "zod";

import { addressSchema } from "./common/address.js";
import { errorMessage, log } from "./common/log.js";
import { sleep } from "./common/sleep.js";
import { runMode } from "./core/config/market.config.js";
import { readInvestConfig } from "./features/invest/invest-config.js";
import { keepBaskets } from "./features/invest/keep-baskets.js";
import { keepVaults } from "./features/invest/keep-vaults.js";
import {
  readInvesting,
  setUpInvesting,
} from "./features/invest/setup-investing.js";
import {
  connectReactive,
  connectTestnet,
} from "./infrastructure/base-sepolia/testnet-clients.js";

const marketSchema = z.object({ poolFactory: addressSchema });

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command !== "setup" && command !== "keep" && command !== "once")
    throw new Error("say what to do: setup, keep or once");

  const config = await readInvestConfig(process.env);
  const chain = connectTestnet(config.rpcUrl, config.privateKey);
  log(`${command} (${runMode(config.isDryRun)})`);
  if (command === "setup") return setUpInvesting(chain, config);

  if (config.isDryRun)
    throw new Error("keep sends transactions: DRY_RUN=false");
  const investing = await readInvesting(config.investFile);
  if (!investing) throw new Error("nothing is deployed yet: run setup first");
  const written = await readFile(`${config.home}/addresses.json`, "utf8");
  const { poolFactory } = marketSchema.parse(JSON.parse(written));

  const reactive = connectReactive(config.reactiveRpcUrl, config.privateKey);
  while (true) {
    try {
      await keepBaskets(chain, investing.basketFactory);
      await keepVaults(chain, reactive, config, poolFactory);
    } catch (error) {
      log(errorMessage(error));
    }
    if (command === "once") return;
    await sleep(config.pollSeconds * 1000);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
