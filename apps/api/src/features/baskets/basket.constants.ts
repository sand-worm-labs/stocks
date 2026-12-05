// The most stocks one basket holds. The contract takes more; this is what the app offers.
export const MAX_BASKET_STOCKS = 500;
export const MAX_BASKETS = 100;
export const MAX_BASKET_NAME = 60;
export const MAX_BASKET_SYMBOL = 11;
export const MAX_CUSTOM_WEIGHT = 1_000_000;
export const MAX_REQUEST_LENGTH = 4000;

// The three the contract can work out from what is on chain today. Market cap and volatility need readings posted there first.
export const WEIGHTINGS = ["equal", "liquidity", "custom"] as const;
// A public basket is what the app calls an ETF
export const VISIBILITIES = ["private", "public"] as const;

export type Weighting = (typeof WEIGHTINGS)[number];
export type Visibility = (typeof VISIBILITIES)[number];
