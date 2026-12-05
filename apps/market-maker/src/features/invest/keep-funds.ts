import { readFile, writeFile } from "node:fs/promises";
import type { Address } from "viem";
import { z } from "zod";

import { addressSchema, isSameAddress } from "../../common/address.js";
import { errorMessage, log } from "../../common/log.js";
import {
  fundAbi,
  vaultAbi,
} from "../../infrastructure/base-sepolia/investing.abis.js";
import {
  accountOf,
  send,
  type Call,
} from "../../infrastructure/base-sepolia/send.js";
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
  owe,
  type FundState,
} from "./fund-cash.js";
import type { InvestConfig } from "./invest-config.js";

const TICK_SPACING = 10;
// The most blocks the public node answers a log question for
const LOG_PAGE = 2_000n;

const fundsSchema = z.array(
  z.object({ address: addressSchema, block: z.coerce.bigint() })
);

type Published = z.infer<typeof fundsSchema>[number];

const stateSchema = z.record(
  z.object({
    fromBlock: z.coerce.bigint(),
    owed: z.record(z.coerce.bigint()),
    exited: z.array(addressSchema),
  })
);

type States = Record<string, FundState>;

async function readStates(file: string): Promise<States> {
  try {
    const written = await readFile(file, "utf8");
    return stateSchema.parse(JSON.parse(written)) as States;
  } catch {
    return {};
  }
}

const writeStates = (file: string, states: States) =>
  writeFile(
    file,
    JSON.stringify(states, (_, v) => (typeof v === "bigint" ? `${v}` : v), 2)
  );

async function publishedFunds(apiUrl: string): Promise<Published[]> {
  const response = await fetch(`${apiUrl}/invest/funds/addresses`);
  if (!response.ok) throw new Error(`the API answered ${response.status}`);
  const answered = await response.json();
  return fundsSchema.parse(answered);
}

// What has been invested since the fund was last looked at
async function investedSince(chain: Testnet, fund: Address, from: bigint) {
  const latest = await chain.testnet.getBlockNumber();
  let total = 0n;
  for (let start = from; start <= latest; start += LOG_PAGE) {
    const end = start + LOG_PAGE - 1n;
    const events = await chain.testnet.getContractEvents({
      address: fund,
      abi: fundAbi,
      eventName: "Invested",
      fromBlock: start,
      toBlock: end < latest ? end : latest,
    });
    for (const { args } of events) total += args.amount ?? 0n;
  }
  return { total, next: latest + 1n };
}

// Sends a call only when the chain says it would go through
async function trySend(chain: Testnet, call: Call): Promise<boolean> {
  try {
    await chain.testnet.simulateContract({
      ...call,
      account: chain.wallet.account,
    });
  } catch {
    return false;
  }
  await send(chain, call);
  return true;
}

async function keepFund(
  chain: Testnet,
  config: InvestConfig,
  poolFactory: Address,
  fund: Address,
  state: FundState
): Promise<FundState> {
  const vault = await chain.testnet.readContract({
    address: fund,
    abi: fundAbi,
    functionName: "vault",
  });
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
    log(`${fund}: portfolio stop, everything sold`);
    next = stocks.reduce(exit, next);
  }
  for (const stock of stocks) {
    const isSold = await trySend(chain, {
      ...read,
      functionName: "exitStock",
      args: [stock],
    });
    if (!isSold) continue;
    log(`${fund}: ${stock} sold by its stop`);
    next = exit(next, stock);
  }

  const { total, next: fromBlock } = await investedSince(
    chain,
    fund,
    next.fromBlock
  );
  next = { ...owe(next, total, stocks), fromBlock };

  for (const stock of stocks) {
    const owed = next.owed[stock] ?? 0n;
    const cash = await chain.testnet.readContract({
      address: config.usdc,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: [vault],
    });
    const amount = owed < cash ? owed : cash;
    if (amount < MIN_TRADE) continue;

    const pool = await chain.testnet.readContract({
      address: poolFactory,
      abi: stockPoolFactoryAbi,
      functionName: "getPool",
      args: [stock, config.usdc, TICK_SPACING],
    });
    const poolRead = { address: pool, abi: stockPoolAbi } as const;
    const [[sqrtPrice], token0] = await Promise.all([
      chain.testnet.readContract({ ...poolRead, functionName: "slot0" }),
      chain.testnet.readContract({ ...poolRead, functionName: "token0" }),
    ]);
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
      log(`${fund}: the rules or the pool refused buying ${stock} for now`);
      continue;
    }
    log(`${fund}: bought ${stock} for ${amount}`);
    next = { ...next, owed: { ...next.owed, [stock]: owed - amount } };
  }
  return next;
}

export async function keepFunds(
  chain: Testnet,
  config: InvestConfig,
  poolFactory: Address
) {
  const funds = await publishedFunds(config.apiUrl).catch((error: unknown) => {
    log(`funds could not be listed: ${errorMessage(error)}`);
    return [];
  });
  const file = `${config.investFile}.funds-state.json`;
  const states = await readStates(file);

  for (const { address, block } of funds) {
    const state = states[address] ?? { fromBlock: block, owed: {}, exited: [] };
    try {
      states[address] = await keepFund(
        chain,
        config,
        poolFactory,
        address,
        state
      );
      // Kept after each, so a stop part way through can't owe the same money twice
      await writeStates(file, states);
    } catch (error) {
      log(`${address}: ${errorMessage(error)}`);
    }
  }
}
