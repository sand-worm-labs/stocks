import {
  type Abi,
  type Address,
  encodeDeployData,
  encodeFunctionData,
  type Hex,
  parseEventLogs,
} from "viem";

import type { RuleSpec } from "@/features/strategies/rules/spec";
import { vaultMakerAbi } from "@/infrastructure/chain/invest.abi";
import type { InvestClient } from "@/infrastructure/chain/invest-chain";

import { type Call, refuse, sameAddress } from "./call";
import type { InvestMarket } from "./invest.constants";

// What is announced beside a new vault or fund: all the app needs to list it, since none of it is kept in the database
export type MadeDetails = {
  // The strategy it was made from
  ref: string;
  name: string;
  symbol?: string;
  stocks: string[];
  rules: RuleSpec[];
};

type Making = {
  functionName: "makeVault" | "makeFund";
  abi: Abi;
  bytecode: Hex;
  args: readonly unknown[];
  details: MadeDetails;
};

// The one call that has the vault maker make it. The maker takes the code and the constructor's arguments apart, and checks both.
export function throughMaker(market: InvestMarket, making: Making) {
  const { functionName, abi, bytecode, args, details } = making;
  const deployment = encodeDeployData({ abi, bytecode, args });
  const encodedArgs: Hex = `0x${deployment.slice(bytecode.length)}`;
  const data = encodeFunctionData({
    abi: vaultMakerAbi,
    functionName,
    args: [bytecode, encodedArgs, JSON.stringify(details)],
  });
  return { to: market.vaultMaker, data };
}

// Where the contract is, once the transaction is checked to be exactly the one planned, sent from the person's wallet
export async function confirmMade(
  client: InvestClient,
  planned: Call,
  wallet: Address,
  hash: Hex
): Promise<Address> {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") refuse("The network turned it down");
  const sent = await client.getTransaction({ hash });
  const isThePlanned =
    !!sent.to &&
    sameAddress(sent.to, planned.to!) &&
    sameAddress(sent.from, wallet) &&
    sent.input.toLowerCase() === planned.data.toLowerCase();
  const fromMaker = receipt.logs.filter(({ address }) =>
    sameAddress(address, planned.to!)
  );
  const [made] = parseEventLogs({ abi: vaultMakerAbi, logs: fromMaker });
  if (!isThePlanned || !made)
    return refuse(
      "That transaction didn't make what was planned for this strategy"
    );
  return made.eventName === "FundMade" ? made.args.fund : made.args.vault;
}
