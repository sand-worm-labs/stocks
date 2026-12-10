import { formatEther } from "viem";

import { errorMessage, log, sleep } from "./common/log.js";
import { readConfig } from "./core/config.js";
import { createCdpFaucet } from "./infrastructure/cdp-faucet.js";
import {
  msUntilReady,
  pickTurn,
  planTurns,
  takeTurn,
} from "./features/gas/daily-claims.js";

// Between two claims, so the faucet isn't asked in a burst while catching up
const PAUSE_MS = 1000;

async function main(): Promise<void> {
  const config = readConfig(process.env);
  const faucet = createCdpFaucet(config);
  const turns = planTurns(config.shares, Date.now());
  for (const { wallet, perDay } of config.shares)
    log(`${wallet}: claiming ${formatEther(perDay)} ETH a day`);

  while (true) {
    const turn = pickTurn(turns, Date.now());
    if (!turn) {
      await sleep(msUntilReady(turns, Date.now()));
      continue;
    }
    // A refusal (the daily limit, a dropped connection) doesn't end the keeper
    try {
      await takeTurn(turn, faucet, Date.now());
      log(`${turn.wallet}: claimed`);
    } catch (error) {
      log(`${turn.wallet}: no claim, ${errorMessage(error)}`);
    }
    await sleep(PAUSE_MS);
  }
}

main().catch(error => {
  console.error(errorMessage(error));
  process.exit(1);
});
