import { z } from "zod";

import { CONDITION_MODE, RULE_TYPE } from "../rules.constants";

// What an agent sends as a rule, and how it is told to write one, shared by every tool that takes rules

// Without this an agent has to guess how a condition is written, is refused, and asks the person about it
const CONDITION_HELP = [
  "Only for condition, buy-when and sell-when.",
  'One comparison is {"left": {"symbol", "indicator"}, "op": ">" or "<", "right": {"symbol", "indicator"} or {"value"}}.',
  'Join several with {"all": [conditions]} (each must be true) or {"any": [conditions]} (one is enough).',
  'An indicator is {"kind": "price"}, or {"kind", "days"} with kind sma, ema, sma-return, rsi, return, volatility, drawdown or std-price.',
  "days are trading days: 5 a week, 21 a month. return, drawdown, sma-return and volatility are fractions (-0.15 is down 15%), rsi is 0 to 100, the rest are USDC.",
  "Write each symbol exactly as the strategy's stocks write it.",
  'Example, below its 200-day average: {"left": {"symbol": "AAPLc", "indicator": {"kind": "price"}}, "op": "<", "right": {"symbol": "AAPLc", "indicator": {"kind": "sma", "days": 200}}}.',
  "Work this out from the person's words yourself: never ask them how to write it.",
].join(" ");

// A rule as `get_rules` gives its setting. The app checks each one in full and says what is wrong with it, so this only says what to send.
export const ruleSetting = z.object({
  type: z.enum([
    RULE_TYPE.budget,
    RULE_TYPE.maxWeight,
    RULE_TYPE.minLiquidity,
    RULE_TYPE.approval,
    RULE_TYPE.stopLoss,
    RULE_TYPE.takeProfit,
    RULE_TYPE.portfolioStop,
    RULE_TYPE.condition,
    RULE_TYPE.schedule,
    RULE_TYPE.maxPerBuy,
    RULE_TYPE.maxInvested,
    RULE_TYPE.limitBuy,
    RULE_TYPE.buyDip,
    RULE_TYPE.buyWhen,
    RULE_TYPE.trailingStop,
    RULE_TYPE.limitSell,
    RULE_TYPE.minHold,
    RULE_TYPE.sellBy,
    RULE_TYPE.sellWhen,
    RULE_TYPE.sellOnFall,
    RULE_TYPE.split,
    RULE_TYPE.pickTop,
  ]),
  amount: z.number().optional(),
  limit: z.number().optional(),
  pause: z.number().optional(),
  mode: z.enum([CONDITION_MODE.never, CONDITION_MODE.only]).optional(),
  condition: z.record(z.unknown()).optional().describe(CONDITION_HELP),
  every: z.enum(["day", "week", "month", "quarter", "year"]).optional(),
  interval: z.number().optional(),
  weekdays: z.array(z.number()).optional(),
  day: z.number().optional(),
  month: z.number().optional(),
  from: z.string().optional(),
  symbol: z.string().optional(),
  price: z.number().optional(),
  fall: z.number().optional(),
  days: z.number().optional(),
  share: z.number().optional(),
  date: z.string().optional(),
  by: z
    .enum(["momentum", "trend", "volatility", "quality", "value", "score"])
    .optional(),
  count: z.number().optional(),
  weights: z
    .object({
      price: z.number().optional(),
      business: z.number().optional(),
      value: z.number().optional(),
    })
    .optional(),
});

export const TRADE_RULES_HELP =
  "Rules for one side of a trade: max-per-buy {amount}, max-invested {amount}, limit-buy {symbol, price}, buy-dip {fall: 0 to 1, days}, buy-when {condition}, trailing-stop {limit}, limit-sell {symbol, price}, min-hold {days}, sell-by {date: YYYY-MM-DD}, sell-when {condition}, sell-on-fall {fall: 0 to 1, days, share?: 0 to 1}. sell-on-fall is the rule for 'sell if it falls 15% in a month', in preference to a condition: a stock's price against what it was `days` trading days ago (5 a week, 21 a month), and `share` is how much of it to sell, left out for all of it. A strategy can have several. A price is of one token in USDC. The buy rules refuse a buy. So do budget (and max-invested) once that much is in, min-liquidity for a thinner pool, and condition while it says not to; none of them refuses a sale. The sell rules, like stop-loss, take-profit and portfolio-stop, never sell by themselves: they say when to, and the person signs the sale. Tell the person that when you set one.";

// The shape of each kind of rule, said the same way by every tool that takes one
export const RULE_SHAPES_HELP =
  "A rule is {type, ...}: budget {amount}, max-weight {limit: 0 to 1}, min-liquidity {amount}, approval, stop-loss {limit}, take-profit {limit}, portfolio-stop {limit, pause?},  condition {mode: never|only, condition}, schedule {every: day|week|month|quarter|year, weekdays? (1 Monday to 7 Sunday, for week), day? (of the month, for month, quarter, year; 31 is the last), month? (for year), interval?, from? (YYYY-MM-DD, needed when interval is over 1)}: the days it may buy, New York time; buying is refused on other days, selling never is. Two rules say which stocks are held and how much goes in each, worked out from past prices or filed company accounts at every rebalance: split {by: volatility} (less money in what swings more; without it, equal parts) and pick-top {by: momentum (12-month return skipping the last month) | trend (furthest above the 200-day average) | volatility (calmest) | quality (most gross profit for its assets) | value (most earnings for its price) | score (highest on the scorecard: price, business and value together), count: fewer than its stocks, weights? {price?, business?, value?: 0 not counted, 1, 2 twice over; only for score}}. They describe how stocks have behaved, not what comes next: call measure_stocks for the numbers and for when each method fails, and say that before you set one.";
