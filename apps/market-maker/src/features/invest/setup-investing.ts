import { writeFile, readFile } from "node:fs/promises";
import { type Abi, type Address, type Hex, keccak256 } from "viem";
import { z } from "zod";

import { addressSchema, toLowercaseAddress } from "../../common/address.js";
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
  // Makes private vaults and funds. Missing in a file written before there was one.
  vaultMaker: addressSchema.optional(),
  // The block the factories were deployed in: where the indexer starts reading
  startBlock: z.number().int().positive().optional(),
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

async function readArtifact(out: string, name: string): Promise<Artifact> {
  const written = await readFile(`${out}/${name}.sol/${name}.json`, "utf8");
  return JSON.parse(written) as Artifact;
}

async function deploy(
  chain: Testnet,
  out: string,
  name: string,
  args: unknown[]
): Promise<{ address: Address; block: number }> {
  const artifact = await readArtifact(out, name);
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
  const block = Number(receipt.blockNumber);
  return { address: receipt.contractAddress, block };
}

// The vault maker runs only the code it is told of here, so it is deployed again whenever a vault or a fund changes
async function deployVaultMaker(chain: Testnet, out: string) {
  const vault = await readArtifact(out, "StrategyVault");
  const fund = await readArtifact(out, "StrategyFund");
  const hashes = [
    keccak256(vault.bytecode.object),
    keccak256(fund.bytecode.object),
  ];
  return deploy(chain, out, "VaultMaker", hashes);
}

// What is missing is deployed: the registry once, and the two factories together so the indexer has one block to start from
async function deployInvesting(
  chain: Testnet,
  config: InvestConfig,
  earlier?: Investing
): Promise<Investing> {
  const out = config.contractsOut;
  const owner = accountOf(chain);
  const registry =
    earlier?.registry ??
    (await deploy(chain, out, "StockRegistry", [config.usdc, owner])).address;
  const factory = await deploy(chain, out, "BasketFactory", [registry]);
  const maker = await deployVaultMaker(chain, out);
  const investing = {
    registry,
    basketFactory: factory.address,
    vaultMaker: maker.address,
    startBlock: factory.block,
  };
  await writeFile(config.investFile, JSON.stringify(investing, null, 2) + "\n");
  return investing;
}

// Deploys what baskets need, once, and lists every stock of the market that isn't listed yet. Run it again and it carries on.
export async function setUpInvesting(chain: Testnet, config: InvestConfig) {
  const markets = await readMarkets(`${config.home}/market.json`);
  if (!markets.length) throw new Error("the market has no stocks to list");
  const earlier = await readInvesting(config.investFile);
  if (config.isDryRun) {
    const what = earlier?.vaultMaker
      ? "list the missing stocks"
      : "deploy, then list";
    log(`dry run: would ${what} (${markets.length} stocks in the market)`);
    return;
  }

  const investing = earlier?.vaultMaker
    ? earlier
    : await deployInvesting(chain, config, earlier);
  const listed = await chain.testnet.readContract({
    address: investing.registry,
    abi: registryAbi,
    functionName: "all",
  });
  const known = new Set(listed.map(toLowercaseAddress));
  const calls = markets
    .filter(({ stock }) => !known.has(toLowercaseAddress(stock)))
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
