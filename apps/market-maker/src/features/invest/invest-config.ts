import { readFile } from "node:fs/promises";
import type { Address, Hex } from "viem";
import { z } from "zod";

import { addressSchema, bytes32Schema } from "../../common/address.js";
import { flag } from "../../core/config/market.config.js";

const environment = z.object({
  // The market these contracts trade in: its addresses, its stocks and the wallet that owns them
  INVEST_HOME: z.string().default("deployments/base-sepolia"),
  // Where the contracts for investing are recorded. A fork's go somewhere else, so they never pass for the real ones.
  INVEST_FILE: z.string().optional(),
  INVEST_RPC_URL: z.string().url().default("https://sepolia.base.org"),
  // Where the vaults' reactive contracts are, which signals are sent to
  REACTIVE_RPC_URL: z.string().url().default("https://lasna-rpc.rnk.dev/"),
  STOCKS_API_URL: z.string().url().default("http://localhost:4000"),
  CONTRACTS_OUT: z.string().default("../contracts/out"),
  KEEP_POLL_SECONDS: z.coerce.number().int().positive().default(15),
  DRY_RUN: flag("true"),
});

const addressesSchema = z.object({
  usdc: addressSchema,
  router: addressSchema,
});
const walletSchema = z.object({ privateKey: bytes32Schema });

export type InvestConfig = {
  home: string;
  investFile: string;
  rpcUrl: string;
  reactiveRpcUrl: string;
  apiUrl: string;
  contractsOut: string;
  pollSeconds: number;
  isDryRun: boolean;
  privateKey: Hex;
  usdc: Address;
  router: Address;
};

const readJson = async (file: string): Promise<unknown> =>
  JSON.parse(await readFile(file, "utf8"));

export async function readInvestConfig(
  env: NodeJS.ProcessEnv
): Promise<InvestConfig> {
  const parsed = environment.parse(env);
  const home = parsed.INVEST_HOME;
  const addressesFile = await readJson(`${home}/addresses.json`);
  const walletFile = await readJson(`${home}/wallet.json`);
  const { usdc, router } = addressesSchema.parse(addressesFile);
  const { privateKey } = walletSchema.parse(walletFile);

  return {
    home,
    investFile: parsed.INVEST_FILE ?? `${home}/investing.json`,
    rpcUrl: parsed.INVEST_RPC_URL,
    reactiveRpcUrl: parsed.REACTIVE_RPC_URL,
    apiUrl: parsed.STOCKS_API_URL,
    contractsOut: parsed.CONTRACTS_OUT,
    pollSeconds: parsed.KEEP_POLL_SECONDS,
    isDryRun: parsed.DRY_RUN,
    privateKey,
    usdc,
    router,
  };
}
