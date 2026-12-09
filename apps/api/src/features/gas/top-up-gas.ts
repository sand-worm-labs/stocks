import type { Address } from "viem";

// What a top-up needs of the chain and the app wallet, so the rule can be tested without either
export type GasChain = {
  balanceOf(address: Address): Promise<bigint>;
  // Sends the wallet its ETH from the app wallet, and answers when it is there. False when it couldn't, most often as the app wallet is dry.
  give(address: Address): Promise<boolean>;
};

export type GasTopUp = "enough" | "sent" | "limited";

/// Gives a wallet the Base Sepolia ETH it needs to pay for its own transactions, once it has too little. A wallet that has enough is left
/// alone, which is what keeps one person from asking for it over and over: it only works again after they have spent what they were given.
export async function topUpGas(
  chain: GasChain,
  address: Address,
  min: bigint
): Promise<GasTopUp> {
  if ((await chain.balanceOf(address)) >= min) return "enough";
  return (await chain.give(address)) ? "sent" : "limited";
}
