import { formatPercent } from "@/common/utils/format";
import {
  checkConditionNow,
  computeFallFromHigh,
  computeFallOver,
  type Series,
} from "@/features/strategies/rules/price-series";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";
import {
  shareToSell,
  formatTradingDays,
  type TradeRule,
} from "@/features/strategies/rules/trade-rules";
import type { Portfolio } from "@/features/strategies/types/holding.types";

const DAY_MS = 86_400_000;
// Closes are one a trading day, five of every seven days
const TRADING_DAYS_A_WEEK = 5 / 7;

export type TradeStanding = {
  reading: string;
  closeness?: number;
  // True when a sell rule has been reached, so the person should look at selling
  broken?: boolean;
};

type Context = {
  portfolio: Portfolio;
  stocks: Series[];
  now: Date;
};

const countDaysSince = (from: string, now: Date) =>
  Math.floor((now.getTime() - new Date(from).getTime()) / DAY_MS);

// The stock that has fallen furthest from its high since the strategy started buying
function readTrailingStanding(limit: number, context: Context): TradeStanding {
  const { portfolio, stocks, now } = context;
  if (!portfolio.startedAt) return { reading: "Nothing is held yet" };
  const closes =
    Math.ceil(countDaysSince(portfolio.startedAt, now) * TRADING_DAYS_A_WEEK) +
    1;
  const falls = portfolio.holdings.flatMap(({ symbol }) => {
    const fall = computeFallFromHigh(symbol, closes, stocks);
    return fall === undefined ? [] : [{ symbol, fall }];
  });
  const [worst] = falls.toSorted((first, second) => second.fall - first.fall);
  if (!worst)
    return { reading: "There is no history yet to check this against" };
  return {
    reading: `${worst.symbol} is ${formatPercent(worst.fall)} below its high`,
    closeness: worst.fall / limit,
    broken: worst.fall >= limit,
  };
}

type SellOnFall = Extract<TradeRule, { type: typeof RULE_TYPE.sellOnFall }>;

// Every stock held that has fallen far enough over the rule's days, or how near the worst of them is
function readFallStanding(rule: SellOnFall, context: Context): TradeStanding {
  const { portfolio, stocks } = context;
  const falls = portfolio.holdings.flatMap(({ symbol }) => {
    const fall = computeFallOver(symbol, rule.days, stocks);
    return fall === undefined ? [] : [{ symbol, fall }];
  });
  const worstFirst = falls.toSorted(
    (first, second) => second.fall - first.fall
  );
  const [worst] = worstFirst;
  if (!worst)
    return { reading: "There is no history yet to check this against" };

  const over = `over ${formatTradingDays(rule.days)}`;
  const down = ({ symbol, fall }: typeof worst) =>
    `${symbol} is down ${formatPercent(fall)}`;
  const closeness = Math.max(worst.fall, 0) / rule.fall;
  const reached = worstFirst.filter(({ fall }) => fall >= rule.fall);
  if (reached.length) {
    const fallen = reached.map(down).join(", ");
    const reading = `${fallen} ${over}: sell ${shareToSell(rule.share)}`;
    return { reading, closeness, broken: true };
  }
  const reading =
    worst.fall > 0 ? `${down(worst)} ${over}` : `No stock is down ${over}`;
  return { reading, closeness, broken: false };
}

// The price of one token of a stock held, as the strategy is valued
function findHeldPrice(symbol: string, { holdings }: Portfolio) {
  const holding = holdings.find(one => one.symbol === symbol);
  return holding && holding.units > 0
    ? holding.value / holding.units
    : undefined;
}

// How a rule about one side of a trade stands today
export function readTradeRule(
  rule: TradeRule,
  context: Context
): TradeStanding {
  const { portfolio, stocks, now } = context;
  const invested = portfolio.holdings.reduce((sum, { cost }) => sum + cost, 0);
  switch (rule.type) {
    case RULE_TYPE.maxPerBuy:
      return { reading: "Checked on each buy" };
    case RULE_TYPE.maxInvested:
      return {
        reading: `${invested.toFixed(0)} of ${rule.amount} USDC invested`,
        closeness: invested / rule.amount,
      };
    case RULE_TYPE.limitBuy:
    case RULE_TYPE.buyDip:
      return { reading: "Checked on each buy" };
    case RULE_TYPE.buyWhen: {
      const isMet = checkConditionNow(rule.condition, stocks);
      if (isMet === undefined)
        return { reading: "There are no prices yet to check this against" };
      return { reading: isMet ? "Buying is open" : "Buying waits" };
    }
    case RULE_TYPE.trailingStop:
      return readTrailingStanding(rule.limit, context);
    case RULE_TYPE.limitSell: {
      const price = findHeldPrice(rule.symbol, portfolio);
      if (price === undefined) return { reading: `${rule.symbol} isn't held` };
      return {
        reading: `${rule.symbol} is at ${price.toFixed(2)} USDC`,
        closeness: price / rule.price,
        broken: price >= rule.price,
      };
    }
    case RULE_TYPE.minHold: {
      if (!portfolio.startedAt) return { reading: "Nothing is held yet" };
      const held = countDaysSince(portfolio.startedAt, now);
      return { reading: `Held for ${held} of ${rule.days} days` };
    }
    case RULE_TYPE.sellBy: {
      const isDue = now.toISOString().slice(0, 10) >= rule.date;
      return {
        reading: isDue ? "The date has come" : `Not until ${rule.date}`,
        broken: isDue,
      };
    }
    case RULE_TYPE.sellWhen: {
      const isMet = checkConditionNow(rule.condition, stocks);
      if (isMet === undefined)
        return { reading: "There are no prices yet to check this against" };
      return {
        reading: isMet ? "It is true right now" : "It is not true right now",
        broken: isMet,
      };
    }
    case RULE_TYPE.sellOnFall:
      return readFallStanding(rule, context);
  }
}
