import { readFile, writeFile } from "node:fs/promises";
import type { Address } from "viem";
import { z } from "zod";

import { addressSchema, isSameAddress } from "../../common/address.js";
import { errorMessage, log } from "../../common/log.js";
import {
  fundAbi,
  vaultAbi,
} from "../../infrastructure/base-sepolia/investing.abis.js";
import { accountOf } from "../../infrastructure/base-sepolia/send.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";
import type { FundState } from "./fund-cash.js";
import type { InvestConfig } from "./invest-config.js";
import { keepRuledVault } from "./keep-ruled-vault.js";
import { keepVault } from "./keep-vault.js";

const signalSchema = z.object({
  token: addressSchema,
  canBuy: z.boolean(),
  isSellDue: z.boolean(),
  isFallDue: z.boolean(),
});

const listSchema = z.array(
  z.object({
    address: addressSchema,
    block: z.coerce.bigint(),
    signals: z.array(signalSchema).default([]),
  })
);

const stateSchema = z.record(
  z.object({
    fromBlock: z.coerce.bigint(),
    owed: z.record(z.coerce.bigint()),
    exited: z.array(addressSchema),
  })
);

type States = Record<string, FundState>;

// A fund holds its money in a vault of its own; a private vault is one itself
type Listed = z.infer<typeof listSchema>[number] & { isFund: boolean };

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

async function listedAt(apiUrl: string, kind: "funds" | "vaults") {
  const response = await fetch(`${apiUrl}/invest/${kind}/addresses`);
  if (!response.ok) throw new Error(`the API answered ${response.status}`);
  const answered = await response.json();
  const listed = listSchema.parse(answered);
  return listed.map(one => ({ ...one, isFund: kind === "funds" }));
}

async function listed(apiUrl: string): Promise<Listed[]> {
  const [funds, vaults] = await Promise.all([
    listedAt(apiUrl, "funds"),
    listedAt(apiUrl, "vaults"),
  ]);
  return [...funds, ...vaults];
}

const vaultOf = async (chain: Testnet, { address, isFund }: Listed) =>
  isFund
    ? chain.testnet.readContract({
        address,
        abi: fundAbi,
        functionName: "vault",
      })
    : address;

// A vault made before every rule was in the contract has no version to say
const versionOf = (chain: Testnet, vault: Address) =>
  chain.testnet
    .readContract({ address: vault, abi: vaultAbi, functionName: "VERSION" })
    .catch(() => 1n);

export async function keepVaults(
  chain: Testnet,
  reactive: Testnet,
  config: InvestConfig,
  poolFactory: Address
) {
  const all = await listed(config.apiUrl).catch((error: unknown) => {
    log(`funds and vaults could not be listed: ${errorMessage(error)}`);
    return [];
  });
  const file = `${config.investFile}.funds-state.json`;
  const states = await readStates(file);

  for (const one of all) {
    const { address, block } = one;
    const state = states[address] ?? { fromBlock: block, owed: {}, exited: [] };
    try {
      const vault = await vaultOf(chain, one);
      const executor = await chain.testnet.readContract({
        address: vault,
        abi: vaultAbi,
        functionName: "executor",
      });
      if (!isSameAddress(executor, accountOf(chain))) continue;
      const version = await versionOf(chain, vault);
      if (version >= 2n) {
        const keeping = { chain, reactive, config, poolFactory, vault };
        await keepRuledVault(keeping, version, one.signals);
        continue;
      }
      states[address] = await keepVault(
        chain,
        config,
        poolFactory,
        vault,
        state
      );
      // Kept after each, so a stop part way through can't owe the same money twice
      await writeStates(file, states);
    } catch (error) {
      log(`${address}: ${errorMessage(error)}`);
    }
  }
}
