import { isBuyable } from "@/features/market/stock";
import { toShortName } from "@/features/strategies/brief/mentioned";
import { buildEqualStrategy } from "@/features/strategies/design/assemble";
import { generateName } from "@/features/strategies/design/strategy-name";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

import type { Design, Market } from "./pipeline.types";

const AMOUNT = String.raw`(?:\$\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:\$|usdc\b|usd\b|dollars\b|bucks\b))`;
// "buy Nvidia", "I just want to buy $100 of Nvidia and Apple", "buy and hold Tesla with 50 USDC"
const PLAIN_BUY = new RegExp(
  String.raw`^\s*(?:i\s+)?(?:(?:just\s+)?(?:want|wanna|need|would like)\s+(?:to\s+)?)?(?:just\s+)?(?:buy|purchase)(?:\s+and\s+(?:just\s+)?hold)?\s+(?:(?<before>${AMOUNT})\s+(?:(?:worth\s+)?of\s+|in\s+)?)?(?<names>.+?)(?:\s+(?:for|with)\s+(?<after>${AMOUNT}))?[\s.!]*$`,
  "i"
);
const FILLER = /\b(?:some|the|stocks?|shares?)\b/gi;
const BETWEEN_NAMES = /\s*(?:,|&|\+|\band\b)\s*/i;

export type PlainBuy = { symbols: string[]; amount?: number };

// The one stock a name is, if it is exactly one that can be bought. The whole of it has to be the name: "nvidia if it drops" is not one.
function findExactSymbol(name: string, market: Market) {
  const said = name.toLowerCase();
  const matches = market.stocks.filter(stock => {
    if (!isBuyable(stock)) return false;
    const ticker = stock.symbol.replace(/c$/, "");
    return [ticker, stock.name, toShortName(stock.name)].some(
      known => known.toLowerCase() === said
    );
  });
  const [only, another] = matches;
  return another ? undefined : only?.symbol;
}

// An order to buy and hold, and nothing else. It is read strictly because money follows it: anything with a condition, a theme or a name
// that isn't a stock on Base is not one, and is designed by the AI as any other idea is.
export function readPlainBuy(
  text: string,
  market: Market
): PlainBuy | undefined {
  const read = PLAIN_BUY.exec(text)?.groups;
  if (!read) return undefined;

  const names = (read.names ?? "")
    .replace(FILLER, " ")
    .split(BETWEEN_NAMES)
    .map(name => name.trim())
    .filter(Boolean);
  if (!names.length) return undefined;

  const found = names.map(name => findExactSymbol(name, market));
  const symbols = found.filter(symbol => symbol !== undefined);
  if (symbols.length !== names.length) return undefined;

  const written = read.before ?? read.after;
  const amount = written ? Number(written.replace(/[^\d.]/g, "")) : undefined;
  return { symbols: [...new Set(symbols)], amount };
}

export function buildPlainBuyDesign(
  brief: string,
  { symbols, amount }: PlainBuy
): Design {
  const name = generateName(brief);
  return {
    name,
    rules: amount ? [{ type: RULE_TYPE.budget, amount }] : [],
    focus: { by: "rules", include: symbols, avoid: [], symbols },
    budget: amount ?? 0,
    strategy: buildEqualStrategy(name, symbols),
    summary: [],
    assumption: "",
  };
}
