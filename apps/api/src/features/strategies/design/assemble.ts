import { aiCoverage } from "@/features/strategies/brief/ai-coverage"
import { ideaCoverage } from "@/features/strategies/brief/idea-coverage"
import { isBuyable } from "@/features/market/stock"
import { spreadAcrossSectors } from "@/features/market/matching/market-pack"
import { findStocks } from "@/features/market/matching/find-stocks"
import type { RuleSpec } from "@/features/strategies/rules/spec"
import type { Stock } from "@/features/market/types/market.types"
import type { Strategy } from "@/features/strategies/types/strategy.types"
import type { Design, DesignDraft, DesignFocus, Market } from "./pipeline.types"

// What the stock picks are chosen with when the rules say nothing. These are not rules: nothing is held to them.
const PICKING_SHARE = 0.35
const PICKING_LIQUIDITY = 100_000
const MOST_STOCKS = 6
const DEFAULT_GOAL = "Growth"
const DEFAULT_HORIZON = "3+ years"
const BENCHMARK = "S&P 500"

function named(items: string[], market: Market) {
  return items.flatMap((item) => findStocks(item, market).map(({ symbol }) => symbol))
}

// Only stocks whose pool holds at least `minLiquidity` are taken: the strategy has a rule that it won't trade thinner ones, so picking one would
// make a strategy that breaks its own rule on the first day
export function pickStocks(include: string[], avoid: string[], market: Market, maxShare: number, minLiquidity = 0) {
  const buyable = market.stocks.filter((stock) => isBuyable(stock) && (stock.liquidity ?? 0) >= minLiquidity)
  const byLiquidity = (a: Stock, b: Stock) => (b.liquidity ?? 0) - (a.liquidity ?? 0)
  const out = new Set(named(avoid, market))
  const asked = [...new Set(named(include, market))].filter((symbol) => !out.has(symbol))
  const want = Math.min(MOST_STOCKS, Math.max(2, Math.ceil(1 / maxShare)))
  const wanted = buyable.filter(({ symbol }) => asked.includes(symbol))
  if (wanted.length) return wanted.toSorted(byLiquidity).slice(0, want)
  // Nothing asked for can be bought on Base: a spread of the market, not its three most traded names every time
  return spreadAcrossSectors(buyable.filter(({ symbol }) => !out.has(symbol)), want)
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
  }
}

// What the "Include" line of the summary says: what was asked for, or that nothing was and the most liquid stocks were taken
function includeText(items: string[], { basis, couldntMatch }: { basis: string; couldntMatch: string[] }) {
  if (basis === "fallback") return `The most liquid stocks (nothing on Base for ${couldntMatch.join(", ")})`
  return items.join(", ") || "The most liquid stocks"
}

// The stocks the AI chose that can really be bought on Base, inside the strategy's own liquidity rule, in the order it chose them. Anything
// else it named is left out here, so a model can never put a stock in that doesn't exist or that the rules would refuse.
function chosenStocks(symbols: string[], market: Market, minLiquidity: number) {
  return [...new Set(symbols)]
    .flatMap((symbol) => market.stocks.find((stock) => stock.symbol === symbol) ?? [])
    .filter((stock) => isBuyable(stock) && (stock.liquidity ?? 0) >= minLiquidity)
    .slice(0, MOST_STOCKS)
}

const limitOf = <Type extends RuleSpec["type"]>(rules: RuleSpec[], type: Type) =>
  rules.find((rule): rule is Extract<RuleSpec, { type: Type }> => rule.type === type)

/// A whole design from its draft, whoever wrote the draft. The stocks are always chosen here, from what can really be bought on Base and
/// inside the draft's own rules, so a model can name what it likes and never put a stock in that doesn't exist.
export function assembleDesign(brief: string, draft: DesignDraft, market: Market): Design {
  const { name, rules } = draft
  const maxWeight = limitOf(rules, "max-weight")?.limit
  const minLiquidity = limitOf(rules, "min-liquidity")?.amount
  const loss = limitOf(rules, "portfolio-stop")?.limit
  const budget = limitOf(rules, "budget")?.amount ?? 0
  const maxShare = maxWeight ?? PICKING_SHARE

  const chosen = chosenStocks(draft.symbols ?? [], market, minLiquidity ?? 0)
  const picked = chosen.length ? chosen : pickStocks(draft.include, draft.avoid, market, maxShare, minLiquidity ?? PICKING_LIQUIDITY)
  const symbols = picked.map(({ symbol }) => symbol)
  const focus: DesignFocus = { by: draft.by, include: draft.include, avoid: draft.avoid, symbols: chosen.map(({ symbol }) => symbol) }
  const coverage =
    draft.by === "ai" ? aiCoverage({ focus, symbols, market, maxShare }) : ideaCoverage({ brief, symbols, market, maxShare })

  return {
    name,
    rules,
    focus,
    budget,
    strategy: strategyOf(name, symbols),
    summary: [
      { label: "Goal", value: draft.goal ?? DEFAULT_GOAL },
      { label: "Horizon", value: draft.horizon ?? DEFAULT_HORIZON },
      { label: "Loss you can live with", term: "Max drawdown limit", value: loss ? `−${Math.round(loss * 100)}%` : "Not set" },
      { label: "Include", value: includeText(draft.include, coverage) },
      { label: "Benchmark", value: BENCHMARK },
    ],
    // Said plainly where the rules are read, so nobody finds out from the results that the stocks they named weren't the ones tested
    assumption: [draft.note, coverage.headline && `${coverage.headline}.`].filter(Boolean).join(" "),
  }
}
