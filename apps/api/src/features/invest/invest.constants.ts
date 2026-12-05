import type { Address } from "viem";

// Deployed on TRADE_CHAIN by apps/market-maker (`pnpm invest-setup`, recorded in deployments/base-sepolia/investing.json). The keeper is the
// worker's wallet: it runs the baskets' rounds and makes the funds' trades, and can't take money out of either.
export const INVEST_MARKET = {
  basketFactory: "0x6a478202139a7eb7bbef8d7a2a4a48fa1219086a" as Address,
  // Makes private vaults and funds, running only the code it was deployed to allow
  vaultMaker: "0x57ed5dc37ee30ded55ea0a18a2fcf3a548e43891" as Address,
  router: "0x7234e84D9E874f2061b79F60C8168A559B97425f" as Address,
  keeper: "0xA26976aC01cE61041c784a61d20423eF01f0d9B2" as Address,
  // Reactive Network's callback proxy on Base Sepolia, which a fund's vault takes when it is made
  callbackProxy: "0x476F44b11F5C942c58f4c8E3d0300E5710743585" as Address,
};

export type InvestMarket = typeof INVEST_MARKET;

export const INVEST_ACTION = {
  invest: "invest",
  claim: "claim",
  cancel: "cancel",
  leave: "leave",
  // A vault whose rules ask first: the owner's OK to spend this much on buying
  approve: "approve",
} as const;

export const OFFER_KIND = {
  basket: "basket",
  etf: "etf",
  fund: "fund",
  vault: "vault",
} as const;

export type OfferKind = (typeof OFFER_KIND)[keyof typeof OFFER_KIND];

// The most one transaction can make a basket with: every stock listed costs gas, and a transaction has a ceiling
export const MAX_DEPLOY_STOCKS = 100;
// The contracts' own limits, until they are audited (DEPOSIT_CEILING in Basket and StrategyVault, MAX_STOCKS in StrategyVault)
export const DEPOSIT_CEILING_USDC = 1_000;
export const MIN_INVEST_USDC = 1;
export const MAX_FUND_STOCKS = 6;

// What every basket is made with. A pool thinner than this is given none of the money.
export const BASKET_SETTINGS = {
  maxSlippageBps: 100,
  driftBps: 500,
  minPoolDepth: 1_000_000_000n,
  roundInterval: 60n,
  cashBps: 0,
  topN: 0,
};
export const FUND_SLIPPAGE_BPS = 100;
// A fund's shares are priced when the investment lands: it is refused if it would get 1% fewer than quoted
export const LEAST_SHARES_BPS = 9_900n;
// Redeeming or claiming looks back at this many rounds for money still the person's
export const MOST_EPOCHS = 200;
