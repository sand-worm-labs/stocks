import type { Address } from "viem";

import { log } from "../../common/log.js";
import { vaultAbi } from "../../infrastructure/base-sepolia/investing.abis.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";
import {
  stockPoolAbi,
  stockPoolFactoryAbi,
  tokenAbi,
} from "../../infrastructure/base-sepolia/testnet.abis.js";
import { leastStock, MIN_TRADE, nextBuy } from "./fund-cash.js";
import type { InvestConfig } from "./invest-config.js";
import { sendSignals, type VaultSignal } from "./send-signals.js";
import { trySend } from "./try-send.js";
import { isBuyClosed, isNewHigh, spendable } from "./vault-work.js";

// The keeper of a vault made with every rule in it: the vault itself says what is still to be bought, so nothing is kept here between rounds

const TICK_SPACING = 10;

// The first vault that takes signals through its reactive contract
const SIGNALLED_VERSION = 3n;

type Keeping = {
  chain: Testnet;
  // The same key on the Reactive Network, where signals are sent
  reactive: Testnet;
  config: InvestConfig;
  poolFactory: Address;
  vault: Address;
};

const readOf = (vault: Address) => ({ address: vault, abi: vaultAbi }) as const;

async function stocksOf({ chain, vault }: Keeping): Promise<Address[]> {
  const read = readOf(vault);
  const count = await chain.testnet.readContract({
    ...read,
    functionName: "stockCount",
  });
  return Promise.all(
    Array.from({ length: Number(count) }, (_, position) =>
      chain.testnet.readContract({
        ...read,
        functionName: "stockList",
        args: [BigInt(position)],
      })
    )
  );
}

// A trailing stop and a portfolio stop are measured from a high, which has to be seen to be kept
async function recordHighs({ chain, vault }: Keeping) {
  const read = readOf(vault);
  const [high, value] = await Promise.all([
    chain.testnet.readContract({ ...read, functionName: "highWatermark" }),
    chain.testnet.readContract({ ...read, functionName: "totalValue" }),
  ]);
  const trailing = await chain.testnet.readContract({
    ...read,
    functionName: "trailingStopBps",
  });
  // With a trailing stop every stock's own high counts, which the vault's total does not show
  if (trailing === 0 && !isNewHigh(high, value)) return;
  await trySend(chain, { ...read, functionName: "poke" });
}

async function makeExits(keeping: Keeping, stocks: Address[]) {
  const { chain, vault } = keeping;
  const read = readOf(vault);
  if (await trySend(chain, { ...read, functionName: "exitAll" }))
    log(`${vault}: portfolio stop, selling everything`);
  for (const stock of stocks) {
    const isSold = await trySend(chain, {
      ...read,
      functionName: "exitStock",
      args: [stock],
    });
    if (isSold) log(`${vault}: a rule sold ${stock}`);
  }
}

// What is left under a cap on what is invested, or nothing when there is no cap
async function investedRoom({ chain, vault }: Keeping, stocks: Address[]) {
  const read = readOf(vault);
  const cap = await chain.testnet.readContract({
    ...read,
    functionName: "maxInvested",
  });
  if (cap === 0n) return undefined;
  const costs = await Promise.all(
    stocks.map(stock =>
      chain.testnet.readContract({
        ...read,
        functionName: "costBasis",
        args: [stock],
      })
    )
  );
  const invested = costs.reduce((total, cost) => total + cost, 0n);
  return cap > invested ? cap - invested : 0n;
}

async function buyOne(keeping: Keeping, stock: Address, stocks: Address[]) {
  const { chain, config, poolFactory, vault } = keeping;
  const read = readOf(vault);
  const owed = await chain.testnet.readContract({
    ...read,
    functionName: "owed",
    args: [stock],
  });
  if (owed < MIN_TRADE) return;

  const [, , , slippageBps, , , , , isAsking] =
    await chain.testnet.readContract({ ...read, functionName: "rules" });
  const cash = await chain.testnet.readContract({
    address: config.usdc,
    abi: tokenAbi,
    functionName: "balanceOf",
    args: [vault],
  });
  const approved = isAsking
    ? await chain.testnet.readContract({
        ...read,
        functionName: "approvedToBuy",
      })
    : undefined;
  const room = await investedRoom(keeping, stocks);
  const affordable = spendable({ owed, cash, approved, room });
  if (affordable < MIN_TRADE) return;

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
  if (amount < MIN_TRADE) return;
  const isUsdcToken0 = token0.toLowerCase() === config.usdc.toLowerCase();
  const minOut = leastStock(amount, sqrtPrice, isUsdcToken0, slippageBps);
  const isBought = await trySend(chain, {
    ...read,
    functionName: "buy",
    args: [stock, amount, minOut],
  });
  if (!isBought) {
    log(`${vault}: the rules or the pool refused buying ${stock} for now`);
    return;
  }
  log(`${vault}: bought ${stock} for ${amount}`);
}

export async function keepRuledVault(
  keeping: Keeping,
  version: bigint,
  signals: VaultSignal[]
) {
  const stocks = await stocksOf(keeping);
  await recordHighs(keeping);
  await makeExits(keeping, stocks);
  for (const stock of stocks) {
    if (isBuyClosed(signals, stock)) continue;
    await buyOne(keeping, stock, stocks);
  }
  // A signal reaches the vault some time later, and the vault acts on it as it arrives
  if (version >= SIGNALLED_VERSION) await sendSignals(keeping, signals);
}
