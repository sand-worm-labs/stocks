import type { Address } from "viem";

import { isSameAddress } from "../../common/address.js";
import { errorMessage, log } from "../../common/log.js";
import {
  basketAbi,
  basketFactoryAbi,
} from "../../infrastructure/base-sepolia/investing.abis.js";
import { accountOf, send } from "../../infrastructure/base-sepolia/send.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";

// Stocks walked in one transaction
const PAGE = 20n;
const IDLE = 0;

// A round turns waiting deposits into shares and the cash into stocks
async function runRound(chain: Testnet, basket: Address) {
  const read = { address: basket, abi: basketAbi } as const;
  const readPhase = () =>
    chain.testnet.readContract({ ...read, functionName: "phase" });

  if ((await readPhase()) === IDLE) {
    const [pending, lastRoundAt, interval] = await Promise.all([
      chain.testnet.readContract({ ...read, functionName: "pendingUsdc" }),
      chain.testnet.readContract({ ...read, functionName: "lastRoundAt" }),
      chain.testnet.readContract({ ...read, functionName: "roundInterval" }),
    ]);
    if (pending === 0n) return;
    const now = BigInt(Math.floor(Date.now() / 1000));
    if (now < lastRoundAt + interval) return;
    await send(chain, { ...read, functionName: "startRound" });
    log(`${basket}: round started for ${pending} waiting`);
  }

  // A round left open by an earlier stop is carried on from where it was
  while ((await readPhase()) !== IDLE)
    await send(chain, { ...read, functionName: "step", args: [PAGE] });
  log(`${basket}: round done`);
}

export async function keepBaskets(chain: Testnet, factory: Address) {
  const read = { address: factory, abi: basketFactoryAbi } as const;
  const count = await chain.testnet.readContract({
    ...read,
    functionName: "count",
  });
  const me = accountOf(chain);

  for (let position = 0n; position < count; position++) {
    const basket = await chain.testnet.readContract({
      ...read,
      functionName: "basketAt",
      args: [position],
    });
    try {
      const keeper = await chain.testnet.readContract({
        address: basket,
        abi: basketAbi,
        functionName: "keeper",
      });
      if (isSameAddress(keeper, me)) await runRound(chain, basket);
    } catch (error) {
      log(`${basket}: ${errorMessage(error)}`);
    }
  }
}
