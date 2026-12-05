export type Visibility = "private" | "public";
export type Weighting = "equal" | "liquidity" | "custom";

export type BasketSummary = {
  id: string;
  name: string;
  symbol: string;
  visibility: Visibility;
  weighting: Weighting;
  status: "draft" | "live";
  // Where it is deployed, once it is
  address?: string;
  stockCount: number;
  topStocks: string[];
  createdAt: string;
  updatedAt: string;
};

export type Basket = BasketSummary & {
  stocks: {
    symbol: string;
    weight?: number;
    name: string;
    isBuyable: boolean;
    share: number;
  }[];
};

// What is saved: the whole basket
export type BasketInput = {
  name: string;
  symbol: string;
  visibility: Visibility;
  weighting: Weighting;
  stocks: { symbol: string; weight?: number }[];
};

// What the agent chose, before anything is saved
export type BasketSuggestion = {
  name: string;
  symbol: string;
  weighting: Weighting;
  symbols: string[];
  note: string;
};

// A stock as the builder lists it
export type PickableStock = {
  symbol: string;
  name: string;
  liquidity: number;
};
