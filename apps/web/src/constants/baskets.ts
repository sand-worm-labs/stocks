// The words and limits of designing a basket. The API holds every basket to the same limits.

import type { Visibility, Weighting } from "@/types/baskets";

export const MAX_BASKET_STOCKS = 500;
// How many stocks of a search are drawn before asking for more
export const STOCKS_SHOWN_AT_ONCE = 50;

export const VISIBILITY_OPTIONS: { value: Visibility; label: string }[] = [
  { value: "private", label: "Private" },
  { value: "public", label: "Public (ETF)" },
];

export const WHO_CAN_INVEST: Record<Visibility, string> = {
  private: "Only you can put money in.",
  public: "Anyone can invest. It is listed as an ETF.",
};

export const WEIGHTING_OPTIONS: { value: Weighting; label: string }[] = [
  { value: "equal", label: "Equal" },
  { value: "liquidity", label: "By liquidity" },
  { value: "custom", label: "Your own" },
];

export const WEIGHTING_HINT: Record<Weighting, string> = {
  equal: "Every stock gets the same share.",
  liquidity: "A stock with more money in its pool gets a larger share.",
  custom:
    "Give each stock a number. Its share is its number out of all of them.",
};
