// Sent on the window when the person has just saved their rules, so the watcher doesn't take their own change for someone else's
export const RULES_SAVED_EVENT = "sandworm:rules-saved";

// The kinds of rule, as a person or an agent sets them
export const RULE_TYPE = {
  budget: "budget",
  maxWeight: "max-weight",
  minLiquidity: "min-liquidity",
  approval: "approval",
  stopLoss: "stop-loss",
  takeProfit: "take-profit",
  portfolioStop: "portfolio-stop",
  condition: "condition",
  schedule: "schedule",
  maxPerBuy: "max-per-buy",
  maxInvested: "max-invested",
  limitBuy: "limit-buy",
  buyDip: "buy-dip",
  buyWhen: "buy-when",
  trailingStop: "trailing-stop",
  limitSell: "limit-sell",
  minHold: "min-hold",
  sellBy: "sell-by",
  sellWhen: "sell-when",
  sellOnFall: "sell-on-fall",
  split: "split",
  pickTop: "pick-top",
} as const;

// A kept rule goes by the same names, except the one about how much a stock's pool holds
export const RULE_KIND = {
  budget: RULE_TYPE.budget,
  maxWeight: RULE_TYPE.maxWeight,
  liquidity: "liquidity",
  approval: RULE_TYPE.approval,
  stopLoss: RULE_TYPE.stopLoss,
  takeProfit: RULE_TYPE.takeProfit,
  portfolioStop: RULE_TYPE.portfolioStop,
  condition: RULE_TYPE.condition,
  schedule: RULE_TYPE.schedule,
  maxPerBuy: RULE_TYPE.maxPerBuy,
  maxInvested: RULE_TYPE.maxInvested,
  limitBuy: RULE_TYPE.limitBuy,
  buyDip: RULE_TYPE.buyDip,
  buyWhen: RULE_TYPE.buyWhen,
  trailingStop: RULE_TYPE.trailingStop,
  limitSell: RULE_TYPE.limitSell,
  minHold: RULE_TYPE.minHold,
  sellBy: RULE_TYPE.sellBy,
  sellWhen: RULE_TYPE.sellWhen,
  sellOnFall: RULE_TYPE.sellOnFall,
  split: RULE_TYPE.split,
  pickTop: RULE_TYPE.pickTop,
} as const;

// Whether a condition stops trading while it is true, or is the only time trading is allowed
export const CONDITION_MODE = { never: "never", only: "only" } as const;

export const RULE_STATE = { holds: "holds", broken: "broken" } as const;
