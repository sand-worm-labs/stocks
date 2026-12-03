import { baseSepolia } from "viem/chains";

// The faucet lives on a test network and nowhere else: the contract refuses to exist on Base or Ethereum
export const FAUCET_CHAIN = baseSepolia;

// How often the "come back in 3h 20m" text is worked out again
export const CLOCK_TICK_MS = 30_000;

export const NOT_SET_UP =
  "The faucet isn't set up yet. Set NEXT_PUBLIC_CASH_FAUCET_ADDRESS to the CashFaucet on Base Sepolia.";
