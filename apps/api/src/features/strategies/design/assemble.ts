import {
  GOAL_ROW,
  HORIZON_ROW,
  INCLUDE_ROW,
  NOT_SET,
  withRow,
} from "@/features/strategies/brief/follow-up";
import { describeDesignCoverage } from "@/features/strategies/brief/ai-coverage";
import { describeIdeaCoverage } from "@/features/strategies/brief/idea-coverage";
import { findMentionedStocks } from "@/features/strategies/brief/mentioned";
import { listSymbols } from "@/features/strategies/language/evaluate";
import { isBuyable } from "@/features/market/stock";
import { findStocks } from "@/features/market/matching/find-stocks";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { Stock } from "@/features/market/types/market.types";
import type { Strategy } from "@/features/strategies/types/strategy.types";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import type {
  Design,
  DesignDraft,
  DesignFocus,
  Market,
} from "./pipeline.types";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// What the stock picks are chosen with when the rules say nothing. These are not rules: nothing is held to them.
const PICKING_SHARE = 0.35;
const PICKING_LIQUIDITY = 100_000;
export const MOST_STOCKS = 6;
const BENCHMARK = "S&P 500";

function findSymbolsNamed(items: string[], market: Market) {
  return items.flatMap(item =>
    findStocks(item, market).map(({ symbol }) => symbol)
  );
}

// Only stocks whose pool holds at least `minLiquidity` are taken: the strategy has a rule that it won't trade thinner ones, so picking one would
// make a strategy that breaks its own rule on the first day
export function pickStocks(
  include: string[],
  avoid: string[],
  market: Market,
  maxShare: number,
  minLiquidity = 0
) {
  const out = new Set(findSymbolsNamed(avoid, market));
  const want = Math.min(MOST_STOCKS, Math.max(2, Math.ceil(1 / maxShare)));
  return findBuyableNamed(include, market, minLiquidity)
    .filter(({ symbol }) => !out.has(symbol))
    .slice(0, want);
}

// Only what was asked for, deepest pool first. When nothing was, or none of it can be bought, there are no stocks: the person never gets one
// they did not name.
function findBuyableNamed(
  items: string[],
  market: Market,
  minLiquidity: number
) {
  const asked = new Set(findSymbolsNamed(items, market));
  return market.stocks
    .filter(stock => isBuyable(stock) && (stock.liquidity ?? 0) >= minLiquidity)
    .filter(({ symbol }) => asked.has(symbol))
    .toSorted(
      (first, second) => (second.liquidity ?? 0) - (first.liquidity ?? 0)
    );
}

// The stocks held in equal parts, which is what buying and testing do with them: nothing ranks them, swaps them or weighs them by how
// much they swing
export function buildEqualStrategy(name: string, symbols: string[]): Strategy {
  return {
    name,
    schedule: "monthly",
    root: {
      type: "group",
      weighting: "equal",
      children: symbols.map(symbol => ({ node: { type: "asset", symbol } })),
    },
  };
}

// What the "Include" line of the summary says: what was asked for, and whether none of it could be found
function includeText(
  items: string[],
  { basis, couldntMatch }: { basis: string; couldntMatch: string[] }
) {
  if (basis === "fallback")
    return `No stocks (nothing on Base for ${couldntMatch.join(", ")})`;
  return items.join(", ") || NOT_SET;
}

// The stocks the AI chose that can really be bought on Base, inside the strategy's own liquidity rule, in the order it chose them. Anything
// else it named is left out here, so a model can never put a stock in that doesn't exist or that the rules would refuse.
function keepBuyableStocks(
  symbols: string[],
  market: Market,
  minLiquidity: number
) {
  return [...new Set(symbols)]
    .flatMap(
      symbol => market.stocks.find(stock => stock.symbol === symbol) ?? []
    )
    .filter(stock => isBuyable(stock) && (stock.liquidity ?? 0) >= minLiquidity)
    .slice(0, MOST_STOCKS);
}

const limitOf = <Type extends RuleSpec["type"]>(
  rules: RuleSpec[],
  type: Type
) =>
  rules.find(
    (rule): rule is Extract<RuleSpec, { type: Type }> => rule.type === type
  );

// The stocks the idea asks for, when no model chose them. A company named outright is taken however thin its pool, unless their own rule says
// otherwise; only what is found by theme is held to a floor they never set.
function readFrom(brief: string, draft: DesignDraft, market: Market) {
  const { rules } = draft;
  const maxShare = limitOf(rules, RULE_TYPE.maxWeight)?.limit ?? PICKING_SHARE;
  const minLiquidity = limitOf(rules, RULE_TYPE.minLiquidity)?.amount;
  const out = new Set(findSymbolsNamed(draft.avoid, market));
  const outright = findBuyableNamed(
    findMentionedStocks(brief, market),
    market,
    minLiquidity ?? 0
  ).filter(({ symbol }) => !out.has(symbol));
  const byTheme = pickStocks(
    draft.include,
    draft.avoid,
    market,
    maxShare,
    minLiquidity ?? PICKING_LIQUIDITY
  );
  const both = new Set([...outright, ...byTheme]);
  if (both.size || minLiquidity !== undefined)
    return [...both].slice(0, MOST_STOCKS);
  // Every stock of the theme is thin or only on the test market. They are taken all the same: the person is asked before buying one.
  return pickStocks(draft.include, draft.avoid, market, maxShare);
}

/// A whole design from its draft, whoever wrote the draft. The stocks are always chosen here, from what can really be bought on Base and
/// inside the draft's own rules, so a model can name what it likes and never put a stock in that doesn't exist.
export function assembleDesign(
  brief: string,
  draft: DesignDraft,
  market: Market
): Design {
  const { name, rules } = draft;
  const maxWeight = limitOf(rules, RULE_TYPE.maxWeight)?.limit;
  const minLiquidity = limitOf(rules, RULE_TYPE.minLiquidity)?.amount;
  const loss = limitOf(rules, RULE_TYPE.portfolioStop)?.limit;
  const budget = limitOf(rules, RULE_TYPE.budget)?.amount ?? 0;
  const maxShare = maxWeight ?? PICKING_SHARE;

  const chosen = keepBuyableStocks(
    draft.symbols ?? [],
    market,
    minLiquidity ?? 0
  );
  const picked = chosen.length ? chosen : readFrom(brief, draft, market);
  const symbols = picked.map(({ symbol }) => symbol);
  const focus: DesignFocus = {
    by: draft.by,
    include: draft.include,
    avoid: draft.avoid,
    // What was found for the ask, whether the AI chose it or its words did: none means Base really has nothing for it
    symbols,
  };
  // A note written by an AI that chose nothing says Base has nothing, which isn't so once its words have found stocks
  const isNoteOutdated = draft.by === "ai" && !chosen.length && symbols.length;
  const note = isNoteOutdated ? undefined : draft.note;
  const coverage =
    draft.by === "ai"
      ? describeDesignCoverage({ focus, symbols, market, maxShare })
      : describeIdeaCoverage({ brief, symbols, market, maxShare });

  return {
    name,
    rules,
    focus,
    budget,
    strategy: buildEqualStrategy(name, symbols),
    summary: [
      { label: "Goal", value: draft.goal ?? NOT_SET },
      { label: "Horizon", value: draft.horizon ?? NOT_SET },
      {
        label: "Loss you can live with",
        term: "Max drawdown limit",
        value: loss ? `−${Math.round(loss * 100)}%` : NOT_SET,
      },
      { label: INCLUDE_ROW, value: includeText(draft.include, coverage) },
      { label: "Benchmark", value: BENCHMARK },
    ],
    // Said plainly where the rules are read, so nobody finds out from the results that the stocks they named weren't the ones tested
    assumption: [note, coverage.headline && `${coverage.headline}.`]
      .filter(Boolean)
      .join(" "),
  };
}

export type FocusChange = {
  goal?: string;
  horizon?: string;
  // What it invests in, in place of what it held
  include?: string[];
  avoid?: string[];
  // Stocks put in beside those it holds, or taken out of them
  add?: string[];
  remove?: string[];
};

// The summary with what it is for as the person said it. What they left out stays as it was.
export function withPurpose(
  summary: StrategyRecord["summary"],
  { goal, horizon }: FocusChange
) {
  const withGoal = goal ? withRow(summary, GOAL_ROW, goal) : summary;
  return horizon ? withRow(withGoal, HORIZON_ROW, horizon) : withGoal;
}

/// A draft with the stocks the person named. Nothing when none of them can be bought, so what the strategy holds is never swapped for
/// something they did not name.
export function withStocks(
  record: StrategyRecord,
  { include, avoid }: FocusChange,
  market: Market
): StrategyRecord | undefined {
  const wanted = include?.length ? include : (record.focus?.include ?? []);
  const unwanted = avoid ?? record.focus?.avoid ?? [];
  // Every stock they named is taken, up to what a strategy holds, whatever the cap on one of them is. Only their own rule says a pool is too
  // thin: leaving out a stock they asked for by a floor they never set would be choosing for them.
  const picked = pickStocks(
    wanted,
    unwanted,
    market,
    1 / MOST_STOCKS,
    getMinLiquidity(record)
  );
  const symbols = picked.map(({ symbol }) => symbol);
  if (!symbols.length) return undefined;

  return buildHoldingDraft(record, symbols, wanted, unwanted);
}

export const getMinLiquidity = (record: StrategyRecord) =>
  limitOf(record.rules, RULE_TYPE.minLiquidity)?.amount ?? 0;

// A draft that holds these stocks, saying what was asked for
function buildHoldingDraft(
  record: StrategyRecord,
  symbols: string[],
  include: string[],
  avoid: string[]
): StrategyRecord {
  const asked = include.join(", ");
  return {
    ...record,
    summary: withRow(record.summary, INCLUDE_ROW, asked || NOT_SET),
    strategy: buildEqualStrategy(record.name, symbols),
    focus: { by: "ai", include, avoid, symbols },
    assumption: `You asked for ${asked || symbols.join(", ")}. This tests ${symbols.join(", ")}.`,
  };
}

/// A draft with stocks put in beside those it holds, or taken out. Nothing when that changes none of them, or would leave it with none.
export function withChangedStocks(
  record: StrategyRecord,
  { add = [], remove = [] }: FocusChange,
  market: Market
): StrategyRecord | undefined {
  const held = listSymbols(record.strategy.root);
  const removed = new Set(findSymbolsNamed(remove, market));
  const kept = held.filter(symbol => !removed.has(symbol));
  const found = findBuyableNamed(add, market, getMinLiquidity(record));
  const added = found
    .map(({ symbol }) => symbol)
    .filter(symbol => !kept.includes(symbol));
  const symbols = [...kept, ...added].slice(0, MOST_STOCKS);
  const isSame = symbols.join() === held.join();
  if (isSame || !symbols.length) return undefined;

  const before = record.focus?.include ?? [];
  const include = [...new Set([...before, ...add])].filter(
    item => !remove.includes(item)
  );
  const avoid = (record.focus?.avoid ?? []).filter(item => !add.includes(item));
  return buildHoldingDraft(record, symbols, include, [...avoid, ...remove]);
}

/// A draft with what the person said afterwards of what it is for and what to invest in
export function withFocus(
  record: StrategyRecord,
  change: FocusChange,
  market: Market
) {
  const described = { ...record, summary: withPurpose(record.summary, change) };
  const { include = [], avoid = [], add = [], remove = [] } = change;
  const replaced = include.length
    ? withStocks(described, change, market)
    : described;
  // Keeping something out takes out what is held of it, and leaves the other stocks as they were
  const taken = include.length ? remove : [...remove, ...avoid];
  if (!replaced || (!add.length && !taken.length)) return replaced;
  return withChangedStocks(replaced, { add, remove: taken }, market);
}
