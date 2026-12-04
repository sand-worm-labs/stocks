import { formatCompactUsd } from "@/common/utils/format";
import { findStocks } from "@/features/market/matching/find-stocks";
import { isBuyable } from "@/features/market/stock";
import { symbolsOf } from "@/features/strategies/language/evaluate";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { type FocusChange, minLiquidityOf, MOST_STOCKS } from "./assemble";
import type { Market } from "./pipeline.types";

type Asked = {
  items: string[];
  held: string[];
  market: Market;
  minLiquidity: number;
};

function whyNot(item: string, { market, minLiquidity }: Asked) {
  const matches = findStocks(item, market);
  if (!matches.length) return "nothing on Base goes by that";
  const buyable = matches.filter(isBuyable);
  if (!buyable.length) return "it is listed on Base but can't be bought yet";
  const isTooThin = buyable.every(
    ({ liquidity }) => (liquidity ?? 0) < minLiquidity
  );
  if (isTooThin)
    return `its pool holds less than your ${formatCompactUsd(minLiquidity)} minimum`;
  return `a strategy holds at most ${MOST_STOCKS} stocks`;
}

/// Each thing asked for that no stock held stands for, with the reason, so nothing is ever dropped without a word
export function leftOut(asked: Asked) {
  const { items, held, market } = asked;
  const isHeld = (item: string) =>
    findStocks(item, market).some(({ symbol }) => held.includes(symbol));
  return items
    .filter(item => !isHeld(item))
    .map(item => `${item}: ${whyNot(item, asked)}`);
}

/// Why a change to the stocks changed none of them, said for each thing asked for
export function whyUnchanged(
  record: StrategyRecord,
  { include = [], add = [] }: FocusChange,
  market: Market
) {
  const reasons = leftOut({
    items: [...include, ...add],
    held: symbolsOf(record.strategy.root),
    market,
    minLiquidity: minLiquidityOf(record),
  });
  const held = symbolsOf(record.strategy.root);
  const why = reasons.length
    ? reasons.join("; ")
    : add.length || include.length
      ? `it already holds what you named (${held.join(", ")})`
      : `it holds ${held.join(", ") || "no stocks"}, and taking that out would leave it as it is or with none`;
  return `Nothing was changed: ${why}`;
}

/// What a change to the stocks did, for whoever asked: what came out, what couldn't go in, and whether its research no longer holds
export function focusReport(
  before: StrategyRecord,
  after: StrategyRecord,
  { include = [], add = [] }: FocusChange,
  market: Market
) {
  const held = symbolsOf(after.strategy.root);
  const had = symbolsOf(before.strategy.root);
  const notAdded = leftOut({
    items: [...include, ...add],
    held,
    market,
    minLiquidity: minLiquidityOf(after),
  });
  const added = held.filter(symbol => !had.includes(symbol));
  const removed = had.filter(symbol => !held.includes(symbol));
  const isResearchDiscarded =
    before.stage !== "rules" && after.stage === "rules";
  return { stocks: held, added, removed, notAdded, isResearchDiscarded };
}
