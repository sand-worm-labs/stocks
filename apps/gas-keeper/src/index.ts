import { formatEther } from "viem";

import { errorMessage, log, sleep } from "./common/log.js";
import { type GasKeeperConfig, readConfig } from "./core/config.js";
import { createChain } from "./infrastructure/base-sepolia.js";
import { createCdpFaucet } from "./infrastructure/cdp-faucet.js";
import { DEFAULT_PACE, topUp } from "./features/gas/top-up.js";

async function main(): Promise<void> {
  const config = readConfig(process.env);
  log(
    `keeping ${config.wallets.length} wallet(s) above ${formatEther(config.minBalance)} ETH`
  );
  while (true) {
    await lookAtEveryWallet(config);
    await sleep(config.checkSeconds * 1000);
  }
}

async function lookAtEveryWallet(config: GasKeeperConfig): Promise<void> {
  const chain = createChain(config.rpcUrl);
  const faucet = createCdpFaucet(config);
  for (const wallet of config.wallets) {
    // One wallet's trouble (the faucet's daily limit, a dropped connection) doesn't hold up the others or end the keeper
    try {
      const result = await topUp(
        chain,
        faucet,
        wallet,
        config.minBalance,
        DEFAULT_PACE,
        sleep
      );
      if (result.kind === "topped-up")
        log(`${wallet}: sent ${result.sent} of ${result.wanted} claims`);
    } catch (error) {
      log(`${wallet}: no top-up, ${errorMessage(error)}`);
    }
  }
}

main().catch(error => {
  console.error(errorMessage(error));
  process.exit(1);
});
