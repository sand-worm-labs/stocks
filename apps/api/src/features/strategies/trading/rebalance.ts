import { positionsOf, getLedger } from "@/features/money/ledger";
import { listSymbols } from "@/features/strategies/language/evaluate";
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

// What the trade of a stock does to its worth: a purchase adds to it, a sale takes from it
function computeWorthChange(trades: Trade[], symbol: string) {
  const traded = trades.find(trade => trade.symbol === symbol);
  if (!traded) return 0;
  return traded.side === TRADE_SIDE.buy ? traded.value : -traded.value;
}

const getDrift = ({ strategy }: StrategyRecord) =>
  strategy.root.type === "rebalance" ? strategy.root.drift : DEFAULT_DRIFT;

// What each held stock should be, as a fraction of the strategy: its share of the plan the research made, and never more than the cap. What the
// cap leaves out stays as cash. A held stock the plan has no place for has no target: it is left alone.
//
// With `shares`, which a split or ranking rule works out from today's prices, those are the targets instead, and a stock of the strategy that
// is no longer among them is to be sold: its target is nothing.
function getTargets(
  record: StrategyRecord,
  held: string[],
  cap: number | undefined,
  shares?: Map<string, number>
) {
  if (shares) {
    const own = listSymbols(record.strategy.root);
    const targeted = held.filter(symbol => own.includes(symbol));
    return new Map(
      targeted.map(symbol => [symbol, shares.get(symbol) ?? 0] as const)
    );
  }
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

// A held stock with today's price, and what it is worth at it (at what was paid, when there is no price)
type PricedHolding = ReturnType<typeof priceHoldings>[number];

function priceHoldings(
  holdings: ReturnType<typeof positionsOf>["holdings"],
  price: Price
) {
  return holdings.map(holding => {
    const at = price(holding.symbol);
    const worth = holding.units * (at ?? holding.entryPrice);
    return { ...holding, at, worth };
  });
}

// What every part of a plan is worked out from
type Basis = {
  value: number;
  targets: Map<string, number>;
  smallest: number;
};

function assessPositions(
  priced: PricedHolding[],
  { value, targets }: Basis,
  { cap, drift }: { cap?: number; drift: number }
) {
  return priced.map(({ symbol, worth }): Position => {
    const weight = value > 0 ? worth / value : 0;
    const target = targets.get(symbol) ?? weight;
    const isOverCap = cap !== undefined && weight > cap + OVER;
    // A stock the ranking has dropped is out, however little of it there is
    const isDropped = target === 0 && weight > 0;
    const isOutOfBand =
      isOverCap || isDropped || Math.abs(weight - target) > drift;
    return { symbol, weight, target, isOverCap, isOutOfBand };
  });
}

// Only a stock outside its band, with a price and enough of it to be worth the fee, is sold back to its target
function planSales(
  priced: PricedHolding[],
  positions: Position[],
  { value, smallest }: Basis
): Trade[] {
  return priced.flatMap(({ symbol, units, at, worth }) => {
    const position = positions.find(one => one.symbol === symbol);
    if (!position?.isOutOfBand || !at) return [];
    const excess = worth - position.target * value;
    if (excess < smallest) return [];

    const sold = Math.min(units, excess / at);
    const gross = sold * at;
    const sale = { symbol, side: TRADE_SIDE.sell, units: sold, price: at };
    return [{ ...sale, value: gross, fee: gross * SWAP_FEE_RATE }];
  });
}

// The cash the plan itself wants to keep: what the targets, and the stocks that have none, leave out
function computeCashToKeep(
  priced: PricedHolding[],
  { value, targets }: Basis
) {
  const aside = priced
    .filter(({ symbol }) => !targets.has(symbol))
    .reduce((sum, { worth }) => sum + worth, 0);
  const targeted = [...targets.values()].reduce(
    (sum, target) => sum + target * value,
    0
  );
  return Math.max(0, value - targeted - aside);
}

type Underweight = {
  symbol: string;
  at: number;
  deficit: number;
  isOutOfBand: boolean;
};

function findUnderweight(
  priced: PricedHolding[],
  positions: Position[],
  { value, targets, smallest }: Basis
): Underweight[] {
  return priced.flatMap(({ symbol, at, worth }) => {
    const target = targets.get(symbol);
    if (!at || target === undefined) return [];
    const deficit = target * value - worth;
    if (deficit < smallest) return [];
    const position = positions.find(one => one.symbol === symbol);
    return [{ symbol, at, deficit, isOutOfBand: position?.isOutOfBand ?? false }];
  });
}

function toBuy(symbol: string, at: number, spend: number): Trade {
  return {
    symbol,
    side: TRADE_SIDE.buy,
    units: spend / at,
    price: at,
    value: spend,
    fee: spend * SWAP_FEE_RATE,
  };
}

// What is bought, with its fee, can't be more than the cash there is to spend. Stocks that have drifted past the band come first.
function planBuys(
  under: Underweight[],
  cashToSpend: number,
  smallest: number
): Trade[] {
  let spendable = cashToSpend / (1 + SWAP_FEE_RATE);
  const buys: Trade[] = [];
  const driftedFirst = [
    under.filter(({ isOutOfBand }) => isOutOfBand),
    under.filter(({ isOutOfBand }) => !isOutOfBand),
  ];
  for (const group of driftedFirst) {
    const wanted = group.reduce((sum, { deficit }) => sum + deficit, 0);
    const scale = wanted > 0 ? Math.min(1, spendable / wanted) : 0;
    for (const { symbol, at, deficit } of group) {
      const spend = deficit * scale;
      if (spend < smallest) continue;
      buys.push(toBuy(symbol, at, spend));
      spendable -= spend;
    }
  }
  return buys;
}

// What each stock would weigh, and the cash there would be, once the trades are made
function simulateTrades(
  priced: PricedHolding[],
  trades: Trade[],
  cash: number
) {
  const cashAfter = trades.reduce(
    (sum, { side, value, fee }) =>
      sum + (side === TRADE_SIDE.sell ? value - fee : -(value + fee)),
    cash
  );
  const worthAfter = priced.map(({ symbol, worth, at }) => {
    const change = computeWorthChange(trades, symbol);
    return { symbol, worth: worth + (at ? change : 0) };
  });
  const valueAfter = worthAfter.reduce(
    (sum, { worth }) => sum + worth,
    cashAfter
  );
  const after = worthAfter.map(({ symbol, worth }) => ({
    symbol,
    weight: valueAfter > 0 ? worth / valueAfter : 0,
  }));
  return { after, cashAfter };
}

// A strategy put back inside its own rules and its own band. Only a stock that has drifted past the band, or past the cap, is sold back to its
// target: trading one that is within its band costs a fee to change nothing worth changing. What that frees, and any cash above what the plan
// keeps, is spent on the stocks that are under their targets, those past the band first. Stocks that aren't held aren't bought: a person who
// sold one meant to.
export function planRebalance(
  record: StrategyRecord,
  price: Price,
  shares?: Map<string, number>
): RebalancePlan {
  const { holdings, cash } = positionsOf(getLedger(record));
  const cap = capOf(record);
  const drift = getDrift(record);
  // A stock the ranking now picks and isn't held is one of the positions too, at nothing, so it is bought
  const entering = [...(shares?.keys() ?? [])]
    .filter(symbol => !holdings.some(one => one.symbol === symbol))
    .map(symbol => ({
      symbol,
      units: 0,
      entryPrice: 0,
      value: 0,
      cost: 0,
    }));
  const priced = priceHoldings([...holdings, ...entering], price);
  const value = priced.reduce((sum, { worth }) => sum + worth, cash);
  const held = priced.map(({ symbol }) => symbol);
  const basis = {
    value,
    targets: getTargets(record, held, cap, shares),
    smallest: Math.max(MIN_BUY_AMOUNT, SMALLEST_TRADE_SHARE * value),
  };
  const positions = assessPositions(priced, basis, { cap, drift });

  const sells = planSales(priced, positions, basis);
  const raised = sells.reduce((sum, trade) => sum + trade.value - trade.fee, 0);
  // Anything above what is kept was freed by a sale or is idle, and belongs in the stocks under their targets, past the band or not
  const cashToSpend = cash + raised - computeCashToKeep(priced, basis);
  const under = findUnderweight(priced, positions, basis);
  const buys = planBuys(under, Math.max(0, cashToSpend), basis.smallest);

  const trades = [...sells, ...buys];
  const unpriced = priced.filter(({ at }) => !at).map(({ symbol }) => symbol);
  return {
    isNeeded: trades.length > 0,
    value,
    drift,
    cap,
    positions,
    trades,
    fees: trades.reduce((sum, { fee }) => sum + fee, 0),
    ...simulateTrades(priced, trades, cash),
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
