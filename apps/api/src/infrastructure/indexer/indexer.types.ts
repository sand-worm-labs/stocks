// What the subgraph (apps/contracts/subgraph) says is deployed. Addresses are lowercase, as it writes them.

export type IndexedBasket = {
  address: string;
  curator: string;
  name: string;
  symbol: string;
  // The hash of the id of the draft it was made from
  ref: string;
  isPrivate: boolean;
  weighting: number;
  stocks: string[];
  // Only a basket weighted by its maker's own numbers has them, one to a stock
  weights: string[];
  createdAt: number;
};

export type IndexedVault = {
  address: string;
  kind: "vault" | "fund";
  // A vault's owner, or a fund's manager
  owner: string;
  // Written by whoever made it: untrusted
  details: string;
  stocks: string[];
  block: number;
  createdAt: number;
};

export type Deployed = { baskets: IndexedBasket[]; vaults: IndexedVault[] };
