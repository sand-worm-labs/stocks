import { writeFile, readFile } from "node:fs/promises";
import type { Abi, Address, Hex } from "viem";
import { z } from "zod";

import { addressSchema, lowercase } from "../../common/address.js";
import { log } from "../../common/log.js";
import { registryAbi } from "../../infrastructure/base-sepolia/investing.abis.js";
import {
  accountOf,
  sendInBatches,
} from "../../infrastructure/base-sepolia/send.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";
import { readMarkets } from "../market/market-files.js";
import type { InvestConfig } from "./invest-config.js";

const TICK_SPACING = 10;
const BATCH_SIZE = 25;

const investingSchema = z.object({
  registry: addressSchema,
  basketFactory: addressSchema,
});

export type Investing = z.infer<typeof investingSchema>;

export async function readInvesting(
  file: string
): Promise<Investing | undefined> {
  try {
    const written = await readFile(file, "utf8");
    return investingSchema.parse(JSON.parse(written));
  } catch {
    return undefined;
  }
}

type Artifact = { abi: Abi; bytecode: { object: Hex } };

async function deploy(
  chain: Testnet,
  out: string,
  name: string,
  args: unknown[]
): Promise<Address> {
  const written = await readFile(`${out}/${name}.sol/${name}.json`, "utf8");
  const artifact = JSON.parse(written) as Artifact;
  const hash = await chain.wallet.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode.object,
    args,
    account: chain.wallet.account!,
    chain: chain.wallet.chain,
  });
  const receipt = await chain.testnet.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) throw new Error(`${name} was not deployed`);
  log(`${name} deployed at ${receipt.contractAddress}`);
  return receipt.contractAddress;
}

async function deployInvesting(
  chain: Testnet,
  config: InvestConfig
): Promise<Investing> {
  const owner = accountOf(chain);
  const out = config.contractsOut;
  const registry = await deploy(chain, out, "StockRegistry", [
    config.usdc,
    owner,
  ]);
  const basketFactory = await deploy(chain, out, "BasketFactory", [registry]);
  const investing = { registry, basketFactory };
  await writeFile(config.investFile, JSON.stringify(investing, null, 2) + "\n");
  return investing;
}

// Deploys what baskets need, once, and lists every stock of the market that isn't listed yet. Run it again and it carries on.
export async function setUpInvesting(chain: Testnet, config: InvestConfig) {
  const markets = await readMarkets(`${config.home}/market.json`);
  if (!markets.length) throw new Error("the market has no stocks to list");
  const earlier = await readInvesting(config.investFile);
  if (config.isDryRun) {
    const what = earlier ? "list the missing stocks" : "deploy, then list";
    log(`dry run: would ${what} (${markets.length} stocks in the market)`);
    return;
  }

  const investing = earlier ?? (await deployInvesting(chain, config));
  const listed = await chain.testnet.readContract({
    address: investing.registry,
    abi: registryAbi,
    functionName: "all",
  });
  const known = new Set(listed.map(lowercase));
  const calls = markets
    .filter(({ stock }) => !known.has(lowercase(stock)))
    .map(({ stock, pool }) => ({
      address: investing.registry,
      abi: registryAbi,
      functionName: "list",
      args: [
        {
          token: stock,
          pool,
          router: config.router,
          tickSpacing: TICK_SPACING,
        },
      ],
    }));
  await sendInBatches(chain, BATCH_SIZE, calls, "listing stocks");
}
