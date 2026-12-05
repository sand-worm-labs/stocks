import { formatPercent } from "@/common/utils/format";
import { isBuyable } from "@/features/market/stock";
import type {
  DesignFocus,
  Market,
} from "@/features/strategies/design/pipeline.types";
import type { IdeaCoverage } from "./idea-coverage";

const list = (items: string[]) =>
  items.length < 3
    ? items.join(" and ")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/// What is said when the stocks on Base can't be read: nothing about what is or isn't there, only that it couldn't be checked
export const getUnavailableCoverage = (): IdeaCoverage => ({
  basis: "unavailable",
  couldntMatch: [],
  listedOnly: [],
  tests: [],
  cashLeft: 0,
  headline: "Couldn't load the stocks on Base just now",
  detail:
    "So I can't say yet which stocks this would test. Try again in a moment, before you confirm.",
});

/// Whether the stocks on Base could be read at all
export const hasMarket = (market: Market) => market.stocks.some(isBuyable);

/// What is said of a strategy with no stocks in it, which can't be confirmed until the idea names some
export const NO_STOCKS_DETAIL =
  "No stocks were added, because only ones you ask for are. Change the idea to say what to invest in.";

type AiInput = {
  focus: DesignFocus;
  symbols: string[];
  market: Market;
  maxShare?: number;
};

/// The coverage of a strategy the person's AI designed. The AI read what they meant and searched Base itself, so this judges the stocks it
/// chose, not words picked out of the idea: whether it found any, and whether they can still be bought.
export function describeDesignCoverage({
  focus,
  symbols,
  market,
  maxShare,
}: AiInput): IdeaCoverage {
  if (!hasMarket(market)) return getUnavailableCoverage();

  const isStockBuyable = (symbol: string) =>
    market.stocks.some(stock => stock.symbol === symbol && isBuyable(stock));
  const tests = symbols.map(symbol => ({
    symbol,
    name: market.stocks.find(stock => stock.symbol === symbol)?.name ?? symbol,
  }));
  const gone = focus.symbols.filter(symbol => !isStockBuyable(symbol));
  const cashLeft =
    maxShare && tests.length ? Math.max(0, 1 - tests.length * maxShare) : 0;
  const cashNote =
    cashLeft > 0.005
      ? ` At ${formatPercent(maxShare ?? 0)} a stock, ${formatPercent(cashLeft)} of the money stays in cash.`
      : "";
  const testing = list(tests.map(({ symbol }) => symbol));
  const base = {
    couldntMatch: [] as string[],
    listedOnly: [] as string[],
    tests,
    cashLeft,
  };

  if (!tests.length) {
    const isMissing = focus.include.length > 0;
    return {
      ...base,
      basis: isMissing ? "fallback" : "open",
      couldntMatch: isMissing ? focus.include : [],
      headline: isMissing
        ? `Nothing on Base for ${list(focus.include)} yet`
        : "No stocks yet",
      detail: NO_STOCKS_DETAIL,
    };
  }

  if (!focus.symbols.length && focus.include.length) {
    return {
      ...base,
      basis: "fallback",
      couldntMatch: focus.include,
      headline: `Nothing on Base for ${list(focus.include)} yet`,
      detail: `Your AI searched the stocks on Base and found none for that, so this would test ${testing} instead. Go ahead with those, or start again with a different idea.${cashNote}`,
    };
  }
  if (gone.length) {
    return {
      ...base,
      basis: "partly",
      couldntMatch: gone,
      headline: `Can't be bought on Base any more: ${list(gone)}`,
      detail: `This tests ${testing}.${cashNote}`,
    };
  }
  if (cashNote)
    return {
      ...base,
      basis: "named",
      headline: "Part of the money stays in cash",
      detail: cashNote.trim(),
    };
  return { ...base, basis: focus.symbols.length ? "named" : "open" };
}
