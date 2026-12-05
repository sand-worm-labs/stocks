// The Reactive Network side of the testnet run: a vault's reactive contract on Lasna, and the gas money its callbacks are paid from
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  type Abi,
  type Address,
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeFunctionData,
  type Hex,
  http,
  parseAbi,
  parseEther,
} from "viem";
import type { PrivateKeyAccount } from "viem/accounts";

import { INVEST_MARKET } from "@/features/invest/invest.constants";
import { TRADE_CHAIN } from "@/features/strategies/trading/trade.constants";

import { note, send } from "./testnet";

const ARTIFACT = join(
  __dirname,
  "../../../../contracts/out/VaultReactive.sol/VaultReactive.json"
);

const lasna = defineChain({
  id: 5318007,
  name: "Reactive Lasna",
  nativeCurrency: { name: "Reactive", symbol: "REACT", decimals: 18 },
  rpcUrls: { default: { http: ["https://lasna-rpc.rnk.dev/"] } },
});

const reader = createPublicClient({ chain: lasna, transport: http() });

const proxyAbi = parseAbi(["function depositTo(address to) payable"]);
const ownerAbi = parseAbi(["function setReactive(address reactive)"]);

type Wiring = {
  owner: PrivateKeyAccount;
  // The vault the reactive contract acts on
  vault: Address;
  // What the owner names it on: the vault itself, or the fund that owns it
  namedOn?: Address;
  sender: Address;
  // Pools whose every swap wakes the vault
  pools?: Address[];
};

async function deploy({ owner, vault, sender, pools = [] }: Wiring) {
  const written = readFileSync(ARTIFACT, "utf8");
  // A forge artifact: its abi and creation code are what the compiler wrote
  const { abi, bytecode } = JSON.parse(written) as {
    abi: Abi;
    bytecode: { object: Hex };
  };
  const wallet = createWalletClient({
    account: owner,
    chain: lasna,
    transport: http(),
  });
  const hash = await wallet.deployContract({
    abi,
    bytecode: bytecode.object,
    args: [BigInt(TRADE_CHAIN.id), vault, pools, 0n, sender],
    value: parseEther("0.05"),
  });
  const receipt = await reader.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success" || !receipt.contractAddress)
    throw new Error(`the reactive contract was not made: ${hash}`);
  return receipt.contractAddress;
}

// What a person does for a vault to run by itself: make its reactive contract, name it, and leave gas money for its callbacks
export async function wireReactive(wiring: Wiring) {
  const { owner, vault, namedOn = vault } = wiring;
  const reactive = await deploy(wiring);
  const naming = encodeFunctionData({
    abi: ownerAbi,
    functionName: "setReactive",
    args: [reactive],
  });
  await send(owner, { to: namedOn, data: naming }, "setReactive");
  const funding = encodeFunctionData({
    abi: proxyAbi,
    functionName: "depositTo",
    args: [vault],
  });
  await send(
    owner,
    {
      to: INVEST_MARKET.callbackProxy,
      data: funding,
      value: parseEther("0.0003"),
    },
    "callback gas money"
  );
  note(`reactive ${reactive} for vault ${vault}`);
  return reactive;
}

// A callback lands a while after what caused it
export async function until(what: string, holds: () => Promise<boolean>) {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (await holds()) return;
    await new Promise(done => setTimeout(done, 5_000));
  }
  throw new Error(`still not so after 3 minutes: ${what}`);
}
