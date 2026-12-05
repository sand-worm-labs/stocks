import type { Address, PublicClient } from "viem";
import type { MarketConfig } from "../../core/config/market.config.js";
import type { Testnet } from "../../infrastructure/base-sepolia/testnet-clients.js";
import type { Market } from "./market-files.js";
import type { Swap } from "./swap-to-price.js";

// What the keeper remembers between rounds
export type KeeperState = {
  token0: Map<Address, Address>;
  approved: Set<Address>;
};

// What a round reads with
export type Reading = {
  config: MarketConfig;
  reader: PublicClient;
  state: KeeperState;
};

// What a round trades with
export type Trading = Reading & { chain: Testnet };

export type Drift = {
  market: Market;
  isStockToken0: boolean;
  from: number;
  toPrice: number;
};

export type Plan = Drift & { legs: number[] };

export type Aim = { plan: Plan; aim: number };

export type Goal = { plan: Plan; swap: Swap };
