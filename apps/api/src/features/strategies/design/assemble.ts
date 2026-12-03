import {
  GOAL_ROW,
  HORIZON_ROW,
  INCLUDE_ROW,
  NOT_SET,
  withRow,
} from "@/features/strategies/brief/follow-up";
import { aiCoverage } from "@/features/strategies/brief/ai-coverage";
import { ideaCoverage } from "@/features/strategies/brief/idea-coverage";
import { mentionedStocks } from "@/features/strategies/brief/mentioned";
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
const MOST_STOCKS = 6;
const BENCHMARK = "S&P 500";

function named(items: string[], market: Market) {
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
  const buyable = market.stocks.filter(
    stock => isBuyable(stock) && (stock.liquidity ?? 0) >= minLiquidity
  );
  const byLiquidity = (a: Stock, b: Stock) =>
    (b.liquidity ?? 0) - (a.liquidity ?? 0);
  const out = new Set(named(avoid, market));
  const asked = [...new Set(named(include, market))].filter(
    symbol => !out.has(symbol)
  );
  const want = Math.min(MOST_STOCKS, Math.max(2, Math.ceil(1 / maxShare)));
  // Only what was asked for. When nothing was, or none of it can be bought, there are no stocks: the person never gets one they did not name
  return buyable
    .filter(({ symbol }) => asked.includes(symbol))
    .toSorted(byLiquidity)
    .slice(0, want);
}

export function strategyOf(name: string, symbols: string[]): Strategy {
  return {
    name,
    schedule: "monthly",
    root: {
      type: "rebalance",
      drift: 0.05,
      every: "weekly",
      child: {
        type: "filter",
        pick: "top",
        count: Math.min(symbols.length, 4),
        by: { kind: "return", days: 126 },
        from: symbols,
        weighting: "inverse-volatility",
        days: 60,
      },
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
function chosenStocks(symbols: string[], market: Market, minLiquidity: number) {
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

  const chosen = chosenStocks(draft.symbols ?? [], market, minLiquidity ?? 0);
  const wanted = [...draft.include, ...mentionedStocks(brief, market)];
  const picked = chosen.length
    ? chosen
    : pickStocks(
        wanted,
        draft.avoid,
        market,
        maxShare,
        minLiquidity ?? PICKING_LIQUIDITY
      );
  const symbols = picked.map(({ symbol }) => symbol);
  const focus: DesignFocus = {
    by: draft.by,
    include: draft.include,
    avoid: draft.avoid,
    symbols: chosen.map(({ symbol }) => symbol),
  };
  const coverage =
    draft.by === "ai"
      ? aiCoverage({ focus, symbols, market, maxShare })
      : ideaCoverage({ brief, symbols, market, maxShare });

  return {
    name,
    rules,
    focus,
    budget,
    strategy: strategyOf(name, symbols),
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
    assumption: [draft.note, coverage.headline && `${coverage.headline}.`]
      .filter(Boolean)
      .join(" "),
  };
}

export type FocusChange = {
  goal?: string;
  horizon?: string;
  include?: string[];
  avoid?: string[];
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
  const minLiquidity = limitOf(record.rules, RULE_TYPE.minLiquidity)?.amount;
  // Every stock they named is taken, up to what a strategy holds, whatever the cap on one of them is
  const picked = pickStocks(
    wanted,
    unwanted,
    market,
    1 / MOST_STOCKS,
    minLiquidity ?? PICKING_LIQUIDITY
  );
  const symbols = picked.map(({ symbol }) => symbol);
  if (!symbols.length) return undefined;

  return {
    ...record,
    summary: withRow(record.summary, INCLUDE_ROW, wanted.join(", ")),
    strategy: strategyOf(record.name, symbols),
    focus: { by: "ai", include: wanted, avoid: unwanted, symbols },
    assumption: `You asked for ${wanted.join(", ")}. This tests ${symbols.join(", ")}.`,
  };
}

/// A draft with what the person said afterwards of what it is for and what to invest in
export function withFocus(
  record: StrategyRecord,
  change: FocusChange,
  market: Market
) {
  const described = { ...record, summary: withPurpose(record.summary, change) };
  const isAboutStocks = Boolean(change.include?.length || change.avoid?.length);
  return isAboutStocks ? withStocks(described, change, market) : described;
}
