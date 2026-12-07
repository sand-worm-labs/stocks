// The builder's own state: what is on screen before it is saved

import { MAX_BASKET_STOCKS } from "@/constants/baskets";
import type {
  Basket,
  BasketInput,
  PickableStock,
  Visibility,
  Weighting,
} from "@/types/baskets";

export type BasketForm = {
  name: string;
  symbol: string;
  visibility: Visibility;
  weighting: Weighting;
  symbols: string[];
  // As typed, so a half-written number isn't lost
  weights: Record<string, string>;
};

export const EMPTY_FORM: BasketForm = {
  name: "",
  symbol: "",
  visibility: "private",
  weighting: "equal",
  symbols: [],
  weights: {},
};

export function toForm(basket: Basket): BasketForm {
  const { name, symbol, visibility, weighting, stocks } = basket;
  const weights = Object.fromEntries(
    stocks.flatMap(stock =>
      stock.weight ? [[stock.symbol, String(stock.weight)]] : []
    )
  );
  const symbols = stocks.map(stock => stock.symbol);
  return { name, symbol, visibility, weighting, symbols, weights };
}

// A stock given no number yet counts as 1
export const getWeight = (form: BasketForm, symbol: string) =>
  Number(form.weights[symbol] ?? "1");

export function toInput(form: BasketForm): BasketInput {
  const { name, symbol, visibility, weighting, symbols } = form;
  const stocks = symbols.map(each =>
    weighting === "custom"
      ? { symbol: each, weight: getWeight(form, each) }
      : { symbol: each }
  );
  return { name: name.trim(), symbol, visibility, weighting, stocks };
}

// Why it can't be saved yet, or nothing when it can
export function findMissing(form: BasketForm) {
  if (!form.symbols.length) return "Add at least one stock";
  if (!form.name.trim()) return "Give it a name";
  if (form.symbol.length < 2) return "Give it a symbol of 2 letters or more";
  const isUnweighted =
    form.weighting === "custom" &&
    form.symbols.some(symbol => !(getWeight(form, symbol) > 0));
  if (isUnweighted) return "Every weight has to be above 0";
  return undefined;
}

// Adds what isn't there yet, in the order given, until the basket is full
export function withAdded(symbols: string[], added: string[]) {
  const fresh = [...new Set(added)].filter(each => !symbols.includes(each));
  return [...symbols, ...fresh].slice(0, MAX_BASKET_STOCKS);
}

// Tickers pasted in any shape: commas, spaces or lines, with or without the token's "c"
export function readTickers(text: string, stocks: PickableStock[]) {
  const names = new Map<string, string>();
  for (const { symbol } of stocks) {
    names.set(symbol.replace(/c$/, "").toUpperCase(), symbol);
    names.set(symbol.toUpperCase(), symbol);
  }
  const words = text.split(/[\s,;]+/).filter(Boolean);
  const found = words.flatMap(word => names.get(word.toUpperCase()) ?? []);
  const unknown = words.filter(word => !names.has(word.toUpperCase()));
  return { found, unknown };
}
