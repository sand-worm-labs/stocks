import { positionsOf, getLedger } from "@/features/money/ledger";
import { MIN_BUY_AMOUNT, SWAP_FEE_RATE } from "./trade.constants";
import {
  LEDGER_KIND,
  TRADE_SIDE,
  type TradeSide,
} from "@/features/money/trade.constants";
import type {
  LedgerLine,
  StrategyRecord,
} from "@/features/strategies/types/strategy-record";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// How far a stock may drift from its target, as a fraction of the strategy, when the strategy doesn't say
export const DEFAULT_DRIFT = 0.05;

// A trade smaller than this share of the strategy is not worth its fee, so it is left for next time
const SMALLEST_TRADE_SHARE = 0.005;

// A weight this far over the cap is over it, not a rounding of it
const OVER = 1e-4;

type Price = (symbol: string) => number | undefined;

export type Position = {
  symbol: string;
  weight: number;
  target: number;
  isOutOfBand: boolean;
  isOverCap: boolean;
};

export type Trade = {
  symbol: string;
  side: TradeSide;
  units: number;
  price: number;
  value: number;
  fee: number;
};

// What putting a strategy back where its rules want it would do, worked out and not done
export type RebalancePlan = {
  isNeeded: boolean;
  // What the strategy is worth now, cash included
  value: number;
  // How far a stock may drift from its target before it is traded back
  drift: number;
  cap?: number;
  positions: Position[];
  trades: Trade[];
  fees: number;
  // What each would be, and the cash, once these trades are made
  after: { symbol: string; weight: number }[];
  cashAfter: number;
  // Held stocks that have no price to trade at, so are left as they are
  unpriced: string[];
};

const capOf = ({ rules }: StrategyRecord) =>
  rules.find(rule => rule.type === RULE_TYPE.maxWeight)?.limit;

const getDrift = ({ strategy }: StrategyRecord) =>
  strategy.root.type === "rebalance" ? strategy.root.drift : DEFAULT_DRIFT;

// What each held stock should be, as a fraction of the strategy: its share of the plan the research made, and never more than the cap. What the
// cap leaves out stays as cash. A held stock the plan has no place for has no target: it is left alone.
function getTargets(
  record: StrategyRecord,
  held: string[],
  cap: number | undefined
) {
  const spend = new Map(
    (record.orders ?? []).map(({ symbol, spend: amount }) => [symbol, amount])
  );
  const planned = held.filter(symbol => spend.has(symbol));
  const total = planned.reduce(
    (sum, symbol) => sum + (spend.get(symbol) ?? 0),
    0
  );
  const targets = new Map<string, number>();
  for (const symbol of planned) {
    const share =
      total > 0 ? (spend.get(symbol) ?? 0) / total : 1 / planned.length;
    targets.set(symbol, Math.min(share, cap ?? 1));
  }
  return targets;
}

// A strategy put back inside its own rules and its own band. Only a stock that has drifted past the band, or past the cap, is sold back to its
// target: trading one that is within its band costs a fee to change nothing worth changing. What that frees, and any cash above what the plan
// keeps, is spent on the stocks that are under their targets, those past the band first. Stocks that aren't held aren't bought: a person who
// sold one meant to.
export function planRebalance(
  record: StrategyRecord,
  price: Price
): RebalancePlan {
  const { holdings, cash } = positionsOf(getLedger(record));
  const cap = capOf(record);
  const drift = getDrift(record);

  const priced = holdings.map(holding => {
    const at = price(holding.symbol);
    return {
      ...holding,
      at,
      worth: holding.units * (at ?? holding.entryPrice),
    };
  });
  const value = priced.reduce((sum, { worth }) => sum + worth, cash);
  const unpriced = priced.filter(({ at }) => !at).map(({ symbol }) => symbol);
  const targets = getTargets(
    record,
    holdings.map(({ symbol }) => symbol),
    cap
  );
  const smallest = Math.max(MIN_BUY_AMOUNT, SMALLEST_TRADE_SHARE * value);

  const positions = priced.map(({ symbol, worth }): Position => {
    const weight = value > 0 ? worth / value : 0;
    const target = targets.get(symbol) ?? weight;
    const isOverCap = cap !== undefined && weight > cap + OVER;
    return {
      symbol,
      weight,
      target,
      isOverCap,
      isOutOfBand: isOverCap || Math.abs(weight - target) > drift,
    };
  });

  const changes = priced.flatMap(({ symbol, units, at, worth }) => {
    const position = positions.find(one => one.symbol === symbol);
    if (!position?.isOutOfBand || !at) return [];
    return [{ symbol, units, at, delta: position.target * value - worth }];
  });

  const sells: Trade[] = changes
    .filter(({ delta }) => -delta >= smallest)
    .map(({ symbol, units, at, delta }) => {
      const sold = Math.min(units, -delta / at);
      const gross = sold * at;
      return {
        symbol,
        side: TRADE_SIDE.sell,
        units: sold,
        price: at,
        value: gross,
        fee: gross * SWAP_FEE_RATE,
      };
    });

  const available =
    cash + sells.reduce((sum, { value: gross, fee }) => sum + gross - fee, 0);

  // The cash the plan itself wants to keep: what the targets, and the stocks that have none, leave out. Anything above it was freed by a sale or
  // is idle, and belongs in the stocks that are under their targets, whether or not they have drifted past the band.
  const aside = priced
    .filter(({ symbol }) => !targets.has(symbol))
    .reduce((sum, { worth }) => sum + worth, 0);
  const keep = Math.max(
    0,
    value -
      [...targets.values()].reduce((sum, target) => sum + target * value, 0) -
      aside
  );
  const under = priced
    .flatMap(({ symbol, at, worth }) => {
      const target = targets.get(symbol);
      return at && target !== undefined
        ? [
            {
              symbol,
              at,
              deficit: target * value - worth,
              isOutOfBand:
                positions.find(one => one.symbol === symbol)?.isOutOfBand ??
                false,
            },
          ]
        : [];
    })
    .filter(({ deficit }) => deficit >= smallest);

  // What is bought, with its fee, can't be more than the cash there is above what is kept. Stocks that have drifted past the band come first.
  let spendable = Math.max(0, available - keep) / (1 + SWAP_FEE_RATE);
  const buys: Trade[] = [];
  for (const group of [
    under.filter(({ isOutOfBand }) => isOutOfBand),
    under.filter(({ isOutOfBand }) => !isOutOfBand),
  ]) {
    const wanted = group.reduce((sum, { deficit }) => sum + deficit, 0);
    const scale = wanted > 0 ? Math.min(1, spendable / wanted) : 0;
    for (const { symbol, at, deficit } of group) {
      const spend = deficit * scale;
      if (spend < smallest) continue;
      buys.push({
        symbol,
        side: TRADE_SIDE.buy,
        units: spend / at,
        price: at,
        value: spend,
        fee: spend * SWAP_FEE_RATE,
      });
      spendable -= spend;
    }
  }

  const trades = [...sells, ...buys];
  const fees = trades.reduce((sum, { fee }) => sum + fee, 0);
  const cashAfter = trades.reduce(
    (sum, { side, value: traded, fee }) =>
      sum + (side === TRADE_SIDE.sell ? traded - fee : -(traded + fee)),
    cash
  );

  const worthAfter = priced.map(({ symbol, worth, at }) => {
    const traded = trades.find(trade => trade.symbol === symbol);
    const change = traded
      ? traded.side === TRADE_SIDE.buy
        ? traded.value
        : -traded.value
      : 0;
    return { symbol, worth: worth + (at ? change : 0) };
  });
  const valueAfter = worthAfter.reduce(
    (sum, { worth }) => sum + worth,
    cashAfter
  );

  return {
    isNeeded: trades.length > 0,
    value,
    drift,
    cap,
    positions,
    trades,
    fees,
    after: worthAfter.map(({ symbol, worth }) => ({
      symbol,
      weight: valueAfter > 0 ? worth / valueAfter : 0,
    })),
    cashAfter,
    unpriced,
  };
}

// The trades as the ledger keeps them: a sale takes its fee off what comes in, a purchase adds it to what goes out
export function rebalanceLines(
  { trades }: Pick<RebalancePlan, "trades">,
  at: string
): LedgerLine[] {
  return trades.map(({ symbol, side, units, price, value, fee }): LedgerLine =>
    side === TRADE_SIDE.sell
      ? {
          kind: LEDGER_KIND.sell,
          symbol,
          units: -units,
          price,
          usdc: value - fee,
          fee,
          at,
        }
      : {
          kind: LEDGER_KIND.buy,
          symbol,
          units,
          price,
          usdc: -(value + fee),
          fee,
          at,
        }
  );
}
