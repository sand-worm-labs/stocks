import { listSymbols } from "@/features/strategies/language/evaluate";

import { assembleDesign } from "./assemble";
import { draftFromIdea } from "./draft-from-idea";
import type { Pipeline, Research } from "./pipeline.types";
import type { Report } from "@/features/research/types/report.types";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

// A limit the person has not set is no limit: a whole portfolio in one stock, or a fall of all of it
const NO_LIMIT = 1;

export { pickStocks } from "./assemble";
export { generateName } from "./strategy-name";

export function splitShares(count: number, maxShare: number) {
  return Array.from({ length: count }, () => Math.min(1 / count, maxShare));
}

const formatUsdc = (amount: number) =>
  amount.toLocaleString("en-US", { maximumFractionDigits: 0 });

export function createLocalPipeline(template: Report): Pipeline {
  return {
    // The idea read by fixed rules. A design the person's AI writes goes through the same assembly (see design/stream).
    async design(brief, market) {
      return assembleDesign(brief, draftFromIdea(brief), market);
    },

    async research({ rules, strategy, budget }, market) {
      const maxShare =
        (
          rules.find(rule => rule.type === RULE_TYPE.maxWeight) as
            { limit: number } | undefined
        )?.limit ?? NO_LIMIT;
      const loss =
        (
          rules.find(rule => rule.type === RULE_TYPE.portfolioStop) as
            { limit: number } | undefined
        )?.limit ?? NO_LIMIT;
      const symbols = listSymbols(strategy.root);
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
      const hasLossLimit = rules.some(
        rule => rule.type === RULE_TYPE.portfolioStop
      );
      const fits = Math.abs(template.tolerance.worst) <= loss;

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
          !hasLossLimit
            ? "You set no loss limit, so there is no line for its example worst drop to stay inside."
            : fits
              ? `Its example worst drop is inside the −${Math.round(loss * 100)}% you said you could live with.`
              : `Its example worst drop is past the −${Math.round(loss * 100)}% you said you'd panic at.`,
        ],
        tolerance: {
          panic: hasLossLimit ? -loss : undefined,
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
