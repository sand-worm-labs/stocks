export type OfferKind = "basket" | "etf" | "fund" | "vault";

// Something money can go into: a deployed basket, a published fund or the person's own vault
export type Offer = {
  kind: OfferKind;
  address: string;
  name: string;
  // A vault has no token, so no symbol
  symbol?: string;
  stocks: { symbol: string; share?: number }[];
  isMine: boolean;
  // The strategy a fund or vault of the person's own was made from
  strategyId?: string;
  // A vault only: the one wallet that can put money in or take it out
  wallet?: string;
};

export type Position = {
  hasShares: boolean;
  // In test USDC, at the test pools; missing when a price can't be trusted
  value?: number;
  // A basket only: money waiting for a round, and money priced whose shares are not collected
  waiting?: number;
  toCollect?: number;
  // A vault that asks before buying only: money it holds back until its owner says yes
  toAllow?: number;
};

export type OfferDetail = Offer & {
  worth?: number;
  // A basket only: all that has ever been put in, against its ceiling
  deposited?: number;
  position?: Position;
};

export type WalletPlan = {
  chainId: number;
  // Without `to` the transaction makes a contract
  calls: { label: string; to?: `0x${string}`; data: `0x${string}` }[];
};

// What a fund or a vault will be, shown before it is signed
export type VaultPlan = WalletPlan & {
  stocks: string[];
  mostUsdc: number;
  // Rules the strategy has that the contract does not hold to
  notCarried: string[];
};

export type InvestRequest =
  | { action: "invest" | "approve"; wallet: string; amount: number }
  | { action: "claim" | "cancel" | "leave"; wallet: string };

// One of the person's strategies, as the page offers it
export type OwnStrategy = {
  id: string;
  name: string;
  status: string;
  symbols: string[];
};
