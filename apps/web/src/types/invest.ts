export type OfferKind = "basket" | "etf" | "fund";

// Something that can be invested in: a deployed basket or a published fund
export type Offer = {
  kind: OfferKind;
  address: string;
  name: string;
  symbol: string;
  stocks: { symbol: string; share?: number }[];
  isMine: boolean;
  // The strategy a fund of the person's own was published from
  strategyId?: string;
};

export type Position = {
  hasShares: boolean;
  // In test USDC, at the test pools; missing when a price can't be trusted
  value?: number;
  // A basket only: money waiting for a round, and money priced whose shares are not collected
  waiting?: number;
  toCollect?: number;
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

export type FundPlan = WalletPlan & {
  stocks: string[];
  mostUsdc: number;
  // Rules the strategy has that a fund's contract does not hold to
  notCarried: string[];
};

export type InvestRequest =
  | { action: "invest"; wallet: string; amount: number }
  | { action: "claim" | "cancel" | "leave"; wallet: string };

// One of the person's strategies, as the page offers it
export type OwnStrategy = {
  id: string;
  name: string;
  status: string;
  symbols: string[];
};
