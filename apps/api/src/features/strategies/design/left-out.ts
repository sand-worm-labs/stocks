import { findNewVersion } from "@/features/strategies/lifecycle/versions";
import { formatCompactUsd } from "@/common/utils/format";
import { findStocks } from "@/features/market/matching/find-stocks";
import { isBuyable } from "@/features/market/stock";
import { listSymbols } from "@/features/strategies/language/evaluate";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { type FocusChange, getMinLiquidity, MOST_STOCKS } from "./assemble";
import type { Market } from "./pipeline.types";

type Asked = {
  items: string[];
  held: string[];
  market: Market;
  minLiquidity: number;
};

function explainRefusal(item: string, { market, minLiquidity }: Asked) {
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
export function findLeftOut(asked: Asked) {
  const { items, held, market } = asked;
  const isHeld = (item: string) =>
    findStocks(item, market).some(({ symbol }) => held.includes(symbol));
  return items
    .filter(item => !isHeld(item))
    .map(item => `${item}: ${explainRefusal(item, asked)}`);
}

/// Why a change to the stocks changed none of them, said for each thing asked for
export function explainNoChange(
  record: StrategyRecord,
  { include = [], add = [] }: FocusChange,
  market: Market
) {
  const reasons = findLeftOut({
    items: [...include, ...add],
    held: listSymbols(record.strategy.root),
    market,
    minLiquidity: getMinLiquidity(record),
  });
  const held = listSymbols(record.strategy.root);
  const hasAskedToAdd = add.length > 0 || include.length > 0;
  const why = reasons.length
    ? reasons.join("; ")
    : explainHeld(held, hasAskedToAdd);
  return `Nothing was changed: ${why}`;
}

// Why nothing changed when everything asked for could have been held
function explainHeld(held: string[], hasAskedToAdd: boolean) {
  const names = held.join(", ");
  if (hasAskedToAdd) return `it already holds what you named (${names})`;
  return `it holds ${names || "no stocks"}, and taking that out would leave it as it is or with none`;
}

/// What a change to the stocks did, for whoever asked: what came out, what couldn't go in, and whether its research no longer holds
export function focusReport(
  before: StrategyRecord,
  after: StrategyRecord,
  { include = [], add = [] }: FocusChange,
  market: Market
) {
  const held = listSymbols(after.strategy.root);
  const had = listSymbols(before.strategy.root);
  const notAdded = findLeftOut({
    items: [...include, ...add],
    held,
    market,
    minLiquidity: getMinLiquidity(after),
  });
  const added = held.filter(symbol => !had.includes(symbol));
  const removed = had.filter(symbol => !held.includes(symbol));
  const isResearchDiscarded =
    before.stage !== "rules" && after.stage === "rules";
  const newVersion = findNewVersion(before, after);
  return {
    stocks: held,
    added,
    removed,
    notAdded,
    isResearchDiscarded,
    newVersion,
  };
}
