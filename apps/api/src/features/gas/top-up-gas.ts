import type { Address } from "viem";

// One way to give a wallet its ETH. It answers once the ETH is there, and false when it couldn't give any.
export type GasSource = (address: Address) => Promise<boolean>;

// What a top-up needs of the chain and of where the ETH comes from, so the rule can be tested without either
export type GasChain = {
  balanceOf(address: Address): Promise<bigint>;
  // In the order they are tried
  sources: GasSource[];
};

export type GasTopUp = "enough" | "sent" | "limited";

/// Gives a wallet the Base Sepolia ETH it needs to pay for its own transactions, once it has too little. A wallet that has enough is left
/// alone, which is what keeps one person from asking for it over and over: it only works again after they have spent what they were given.
/// The first source that gives is enough; the others are there for when it has run dry or been turned down.
export async function topUpGas(
  chain: GasChain,
  address: Address,
  min: bigint
): Promise<GasTopUp> {
  if ((await chain.balanceOf(address)) >= min) return "enough";
  for (const give of chain.sources) {
    if (await give(address)) return "sent";
  }
  return "limited";
}
