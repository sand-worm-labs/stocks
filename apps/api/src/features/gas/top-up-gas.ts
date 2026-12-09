import type { Address } from "viem";

// What a top-up needs of the chain, so the rule can be tested without one
export type GasChain = {
  balanceOf(address: Address): Promise<bigint>;
  // Sends the amount from the tank and answers when it is mined
  send(to: Address, value: bigint): Promise<void>;
  tankBalance(): Promise<bigint>;
};

export type GasTopUp = "enough" | "sent" | "empty";

/// Gives a wallet the Base Sepolia ETH it needs to pay for its own transactions, once it has too little. A wallet that has enough is left
/// alone, which is what keeps one person from asking for it over and over: it only works again after they have spent what they were given.
export async function topUpGas(
  chain: GasChain,
  address: Address,
  { min, drip }: { min: bigint; drip: bigint }
): Promise<GasTopUp> {
  if ((await chain.balanceOf(address)) >= min) return "enough";
  if ((await chain.tankBalance()) < drip) return "empty";
  await chain.send(address, drip);
  return "sent";
}
