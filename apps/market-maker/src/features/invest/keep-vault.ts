import type { Address } from "viem";

import { isSameAddress } from "../../common/address.js";
import { log } from "../../common/log.js";
import { vaultAbi } from "../../infrastructure/base-sepolia/investing.abis.js";
import { accountOf } from "../../infrastructure/base-sepolia/send.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";
import {
  stockPoolAbi,
  stockPoolFactoryAbi,
  tokenAbi,
} from "../../infrastructure/base-sepolia/testnet.abis.js";
import {
  exit,
  leastStock,
  MIN_TRADE,
  nextBuy,
  owe,
  withinCash,
  type FundState,
} from "./fund-cash.js";
import type { InvestConfig } from "./invest-config.js";
import { trySend } from "./try-send.js";

const TICK_SPACING = 10;
// The most blocks the public node answers a log question for
const LOG_PAGE = 200n;

// What has been put in since the vault was last looked at
async function depositedSince(chain: Testnet, vault: Address, from: bigint) {
  const latest = await chain.testnet.getBlockNumber();
  let total = 0n;
  for (let start = from; start <= latest; start += LOG_PAGE) {
    const end = start + LOG_PAGE - 1n;
    const events = await chain.testnet.getContractEvents({
      address: vault,
      abi: vaultAbi,
      eventName: "Deposited",
      fromBlock: start,
      toBlock: end < latest ? end : latest,
    });
    for (const { args } of events) total += args.amount ?? 0n;
  }
  return { total, next: latest + 1n };
}

// Runs the vault's stops and buys what was newly put in, in equal parts
export async function keepVault(
  chain: Testnet,
  config: InvestConfig,
  poolFactory: Address,
  vault: Address,
  state: FundState
): Promise<FundState> {
  const read = { address: vault, abi: vaultAbi } as const;
  const executor = await chain.testnet.readContract({
    ...read,
    functionName: "executor",
  });
  if (!isSameAddress(executor, accountOf(chain))) return state;

  const count = await chain.testnet.readContract({
    ...read,
    functionName: "stockCount",
  });
  const stocks = await Promise.all(
    Array.from({ length: Number(count) }, (_, position) =>
      chain.testnet.readContract({
        ...read,
        functionName: "stockList",
        args: [BigInt(position)],
      })
    )
  );
  const [, , , slippageBps] = await chain.testnet.readContract({
    ...read,
    functionName: "rules",
  });

  // The stops first: the vault itself refuses one whose condition does not hold
  let next = state;
  if (await trySend(chain, { ...read, functionName: "exitAll" })) {
    log(`${vault}: portfolio stop, everything sold`);
    next = stocks.reduce(exit, next);
  }
  for (const stock of stocks) {
    const isSold = await trySend(chain, {
      ...read,
      functionName: "exitStock",
      args: [stock],
    });
    if (!isSold) continue;
    log(`${vault}: ${stock} sold by its stop`);
    next = exit(next, stock);
  }

  const { total, next: fromBlock } = await depositedSince(
    chain,
    vault,
    next.fromBlock
  );
  const held = await chain.testnet.readContract({
    address: config.usdc,
    abi: tokenAbi,
    functionName: "balanceOf",
    args: [vault],
  });
  next = withinCash({ ...owe(next, total, stocks), fromBlock }, held);

  for (const stock of stocks) {
    const owed = next.owed[stock] ?? 0n;
    const cash = await chain.testnet.readContract({
      address: config.usdc,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: [vault],
    });
    const affordable = owed < cash ? owed : cash;
    if (affordable < MIN_TRADE) continue;

    const pool = await chain.testnet.readContract({
      address: poolFactory,
      abi: stockPoolFactoryAbi,
      functionName: "getPool",
      args: [stock, config.usdc, TICK_SPACING],
    });
    const poolRead = { address: pool, abi: stockPoolAbi } as const;
    const [[sqrtPrice], token0, poolUsdc] = await Promise.all([
      chain.testnet.readContract({ ...poolRead, functionName: "slot0" }),
      chain.testnet.readContract({ ...poolRead, functionName: "token0" }),
      chain.testnet.readContract({
        address: config.usdc,
        abi: tokenAbi,
        functionName: "balanceOf",
        args: [pool],
      }),
    ]);
    const amount = nextBuy(affordable, poolUsdc, slippageBps);
    // A pool this thin can't take even the smallest trade
    if (amount < MIN_TRADE) continue;
    const minOut = leastStock(
      amount,
      sqrtPrice,
      isSameAddress(token0, config.usdc),
      slippageBps
    );
    const isBought = await trySend(chain, {
      ...read,
      functionName: "buy",
      args: [stock, amount, minOut],
    });
    if (!isBought) {
      log(`${vault}: the rules or the pool refused buying ${stock} for now`);
      continue;
    }
    log(`${vault}: bought ${stock} for ${amount}`);
    next = { ...next, owed: { ...next.owed, [stock]: owed - amount } };
  }
  return next;
}
