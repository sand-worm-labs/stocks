import { RULE_TYPE } from "@/constants/rules";
import { analyzeBrief } from "@/lib/brief/analyze";
import { isBuyable } from "@/lib/markets/stock";
import type { RuleSpec } from "@/lib/rules/spec";
import type { Stock } from "@/types/markets";
import type { Design, Market, Pipeline, Research } from "@/types/pipeline";
import type { Report } from "@/types/report";
import type { Strategy } from "@/types/strategy";

const DEFAULT_BUDGET = 500;
const DEFAULT_MAX_SHARE = 0.35;
const DEFAULT_LIQUIDITY = 100_000;
const MOST_STOCKS = 6;
const STOP_PAUSE_DAYS = 63;

// The example's worst drop against their loss limit, when they set one
function describeExampleFall(loss: number | undefined, fits: boolean) {
  if (loss === undefined) return "You set no loss limit.";
  const limit = `−${Math.round(loss * 100)}%`;
  return fits
    ? `Its example worst drop is inside the ${limit} loss limit you set.`
    : `Its example worst drop is past the ${limit} loss limit you set.`;
}

const normalizeText = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const capitalizeFirst = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

function findSymbolsNamed(items: string[], { stocks, categories }: Market) {
  return items.flatMap(item => {
    const wanted = normalizeText(item);
    const theme = categories.find(
      ({ id, label }) =>
        normalizeText(label) === wanted || normalizeText(id) === wanted
    );
    if (theme) return theme.symbols;
    return stocks
      .filter(
        ({ symbol, name }) =>
          normalizeText(symbol.replace(/c$/, "")) === wanted ||
          normalizeText(name).includes(wanted)
      )
      .map(({ symbol }) => symbol);
  });
}

export function pickStocks(
  include: string[],
  avoid: string[],
  market: Market,
  maxShare: number
) {
  const buyable = market.stocks.filter(isBuyable);
  const compareLiquidity = (first: Stock, second: Stock) =>
    (second.liquidity ?? 0) - (first.liquidity ?? 0);
  const out = new Set(findSymbolsNamed(avoid, market));
  const asked = [...new Set(findSymbolsNamed(include, market))].filter(
    symbol => !out.has(symbol)
  );
  const pool = asked.length
    ? buyable.filter(({ symbol }) => asked.includes(symbol))
    : buyable.filter(({ symbol }) => !out.has(symbol));
  const want = Math.min(MOST_STOCKS, Math.max(2, Math.ceil(1 / maxShare)));
  return pool.toSorted(compareLiquidity).slice(0, want);
}

export function splitShares(count: number, maxShare: number) {
  return Array.from({ length: count }, () => Math.min(1 / count, maxShare));
}

function nameFor(
  brief: string,
  theme: string | undefined,
  maxShare: number | undefined
) {
  const base = theme
    ? capitalizeFirst(theme)
    : capitalizeFirst(brief.trim().split(/\s+/).slice(0, 4).join(" ")).replace(
        /[.,;:]+$/,
        ""
      );
  return `${base}${maxShare ? `, capped at ${Math.round(maxShare * 100)}%` : ""}`.slice(
    0,
    60
  );
}

function designStrategy(name: string, symbols: string[]): Strategy {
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

const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;
const formatUsdc = (amount: number) =>
  amount.toLocaleString("en-US", { maximumFractionDigits: 0 });

export function createLocalPipeline(template: Report): Pipeline {
  return {
    async design(brief, market) {
      const { fields } = analyzeBrief(brief);
      const budget = fields.budget?.value ?? DEFAULT_BUDGET;
      const maxShare = fields.maxPerStock
        ? fields.maxPerStock.value / 100
        : DEFAULT_MAX_SHARE;
      // A loss limit is only ever theirs: with none said, nothing is sold for a fall
      const loss = fields.loss?.value;
      const picked = pickStocks(
        fields.include.items,
        fields.avoid.items,
        market,
        maxShare
      );
      const name = nameFor(
        brief,
        fields.include.items[0],
        fields.maxPerStock && maxShare
      );

      const rules: RuleSpec[] = [
        { type: RULE_TYPE.budget, amount: budget },
        { type: RULE_TYPE.maxWeight, limit: maxShare },
        {
          type: RULE_TYPE.minLiquidity,
          amount: fields.minLiquidity ?? DEFAULT_LIQUIDITY,
        },
        ...(fields.askBeforeBuying
          ? [{ type: RULE_TYPE.approval } as const]
          : []),
        ...(loss === undefined
          ? []
          : [
              {
                type: RULE_TYPE.portfolioStop,
                limit: loss / 100,
                pause: STOP_PAUSE_DAYS,
              } as const,
            ]),
      ];
      const assumed = [
        !fields.budget && `a budget of ${formatUsdc(DEFAULT_BUDGET)} USDC`,
        !fields.maxPerStock &&
          `no more than ${formatPercent(DEFAULT_MAX_SHARE)} in one stock`,
        !picked.length && "the most liquid stocks, as none were named",
      ].filter(Boolean);

      return {
        name,
        rules,
        budget,
        strategy: designStrategy(
          name,
          picked.map(({ symbol }) => symbol)
        ),
        summary: [
          { label: "Goal", value: fields.goals.join(", ") || "Growth" },
          { label: "Horizon", value: fields.horizon?.value ?? "3+ years" },
          {
            label: "Loss you can live with",
            term: "Max drawdown limit",
            value: loss === undefined ? "None set" : `−${loss}%`,
          },
          {
            label: "Include",
            value: fields.include.items.join(", ") || "The most liquid stocks",
          },
          { label: "Benchmark", value: "S&P 500" },
        ],
        assumption: assumed.length
          ? `Your idea didn't say, so I assumed ${assumed.join(", ")}.`
          : "I read everything in your idea as written.",
      } satisfies Design;
    },

    async research({ rules, strategy, budget }, market) {
      const maxShare =
        (
          rules.find(rule => rule.type === RULE_TYPE.maxWeight) as
            | { limit: number }
            | undefined
        )?.limit ?? DEFAULT_MAX_SHARE;
      const loss = (
        rules.find(rule => rule.type === RULE_TYPE.portfolioStop) as
          | { limit: number }
          | undefined
      )?.limit;
      const symbols =
        strategy.root.type === "rebalance" &&
        strategy.root.child.type === "filter"
          ? strategy.root.child.from
          : [];
      const chosen = symbols.flatMap(
        symbol =>
          market.stocks.find(stock => stock.symbol === symbol && stock.price) ??
          []
      );
      const weights = splitShares(chosen.length, maxShare);
      const orders = chosen.map(({ symbol, price = 1, liquidity = 1 }, i) => {
        const spend = budget * (weights[i] ?? 0);
        return {
          symbol,
          spend,
          receive: spend / price,
          impact: Math.min(spend / liquidity, 0.05),
        };
      });
      const invested = orders.reduce((sum, { spend }) => sum + spend, 0);
      const cash = budget - invested;
      const fits =
        loss === undefined || Math.abs(template.tolerance.worst) <= loss;

      const report: Report = {
        ...template,
        preview: true,
        verdict: { label: "Example results", tone: "warning" },
        headline: "Your strategy is designed and ready to review.",
        plan: `Buy ${chosen.length} stocks for ${formatUsdc(invested)} USDC${cash > 0.5 ? ` · keep ${formatUsdc(cash)} USDC as cash` : ""}`,
        allocation: [
          ...chosen.map(({ symbol }, i) => ({
            symbol,
            weight: weights[i] ?? 0,
          })),
          ...(cash > 0.5 ? [{ symbol: "USDC", weight: cash / budget }] : []),
        ],
        summary: [
          `${formatUsdc(invested)} USDC across ${chosen.map(({ symbol }) => symbol.replace(/c$/, "")).join(", ")}${cash > 0.5 ? `; ${formatUsdc(cash)} USDC stays as cash` : ""}.`,
          "The growth, worst drop and other figures below are an example, not a test of this strategy.",
          describeExampleFall(loss, fits),
        ],
        tolerance: {
          panic: loss === undefined ? undefined : -loss,
          worst: template.tolerance.worst,
          fits,
          text: fits
            ? "Yes, on the example numbers."
            : "No, on the example numbers.",
        },
        concentration: chosen.map(({ symbol }, i) => ({
          symbol,
          weight: weights[i] ?? 0,
          risk: weights[i] ?? 0,
        })),
        liquidity: chosen.map(({ symbol, liquidity = 0 }, i) => ({
          symbol,
          token: liquidity,
          share: liquidity ? (orders[i]?.spend ?? 0) / liquidity : 0,
        })),
        research: chosen.map(({ symbol, name: company }) => ({
          symbol,
          text: `${company} was picked from your idea. The agent hasn't researched it yet.`,
          label: "Assumption" as const,
        })),
      };
      return { report, orders } satisfies Research;
    },
  };
}
