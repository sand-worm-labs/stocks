import { baseSepolia } from "viem/chains";

import { USDC_ADDRESS } from "@/infrastructure/chain/chains";

// Where trading with a wallet happens, for now: Base Sepolia, on its test USDC. Moving to Base is changing this one line.
export const TRADE_CHAIN = baseSepolia;

export const SWAP_FEE_RATE = 0.003;

// Our own market on TRADE_CHAIN (apps/market-maker/deployments/base-sepolia/addresses.json): a pool for every stock against our test USDC, and
// the contract a person's wallet trades through (apps/contracts, StockBasket). Deploying the market again means changing these.
export const TEST_MARKET = {
  usdc: USDC_ADDRESS[TRADE_CHAIN.id],
  stocks: "0xFe0123123B3abf1bC7Bd3eeDF603b54489B993d1",
  poolFactory: "0x0869D5937778886b84D39a6B17e182B45b7C1C70",
  basket: "0x71aE3d5ad5d34499162a7Ec1B2ea38973818ad85",
  tickSpacing: 10,
} as const;

// A test stock counts in 8 decimals, like the real tokens on Base
export const STOCK_DECIMALS = 8;

// How far below its quote a swap may land before the chain refuses it
export const DEFAULT_SLIPPAGE_BPS = 50;
export const MAX_SLIPPAGE_BPS = 500;
// How long a planned trade may wait to be signed before the chain refuses it
export const TRADE_DEADLINE_SECONDS = 20 * 60;
export const NETWORK_FEE = 0.01;
export const MIN_BUY_AMOUNT = 1;
// The most that can be put in at once while the trading is on testnet, where the USDC is free
export const TESTNET_DEPOSIT_MAX = 100_000;
