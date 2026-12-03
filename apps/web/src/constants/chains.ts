import { base, baseSepolia } from "viem/chains";

export const APP_CHAINS = [baseSepolia, base] as const;

export const appChainById = (id: number | string | undefined) =>
  APP_CHAINS.find(chain => chain.id === Number(id));

// The USDC on each of them, both with 6 decimals: on Base Sepolia our own test USDC (apps/contracts, TestUSDC), which the faucet hands out and
// the test stock pools trade against, and on Base Circle's
export const USDC_ADDRESS = {
  [baseSepolia.id]: "0x9a341B47D575B151ea694873cB923F5b0c758501",
  [base.id]: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
} as const;

export const USDC_DECIMALS = 6;
