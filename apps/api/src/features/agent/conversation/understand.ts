import type { Stock } from "@/features/market/types/market.types";

import {
  EVERYDAY_WORDS,
  MONEY,
  NOT_A_NAME,
  PERCENT,
  SHARES,
  SHORTEST_NAME,
  THOUSAND,
  WORDS,
} from "./understand.constants";

// What the person is asking for, in the few things the agent can do or say about a strategy. Anything else is `unknown`, and the agent says
// what it can do instead of guessing.
export type Intent =
  | { kind: "standing" }
  | { kind: "holdings"; symbols: string[] }
  | { kind: "rules" }
  | { kind: "cash" }
  | { kind: "research" }
  | { kind: "add-funds"; amount?: number }
  | { kind: "take-out-cash"; amount?: number }
  // `symbols` is empty when no stock was named; `named` is what was said, for a stock that is not in the strategy
  // `isEverything` is "sell half of everything": no stock is named, but it is every one of them that is meant
  | {
      kind: "sell";
      symbols: string[];
      named?: string;
      share?: number;
      isEverything: boolean;
    }
  | { kind: "more-of"; symbol?: string; named?: string; target?: number }
  | { kind: "close" }
  | { kind: "rebalance" }
  | { kind: "delete" }
  | { kind: "change-rules" }
  | { kind: "change-stocks" }
  | { kind: "confirm" }
  | { kind: "help" }
  | { kind: "unknown" };

type Known = Pick<Stock, "symbol" | "name">;

function readPercent(text: string) {
  const found = PERCENT.exec(text);
  return found ? Number(found[1]) / 100 : undefined;
}

function readAmount(text: string) {
  const found = MONEY.exec(text.replace(PERCENT, " "));
  if (!found) return undefined;
  const amount =
    Number(found[1]!.replace(/,/g, "")) * (found[2] ? THOUSAND : 1);
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

// A stock is named by its ticker or by the first word of its company's name ("Amazon", "AMZN"); the token's own "c" on the end is left off.
function listStockWords({ symbol, name }: Known) {
  const ticker = symbol.replace(/c$/, "").toLowerCase();
  const company =
    name
      .split(/[\s.,]+/)
      .find(word => !NOT_A_NAME.has(word.toLowerCase()))
      ?.toLowerCase() ?? "";
  const names = [symbol.toLowerCase(), ticker, company].filter(
    word => word.length >= SHORTEST_NAME && !EVERYDAY_WORDS.has(word)
  );
  return [...new Set(names)];
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/// The stocks a message names, each once, in the order they are named
export function findNamedStocks(text: string, stocks: Known[]) {
  const found = stocks.flatMap(stock =>
    listStockWords(stock).flatMap(word => {
      const at = text.search(new RegExp(`\\b${escape(word)}\\b`));
      return at === -1 ? [] : [{ stock, at, word }];
    })
  );
  const firstFirst = found.toSorted((first, second) => first.at - second.at);
  return [
    ...new Map(
      firstFirst.map(({ stock, word }) => [stock.symbol, { stock, word }])
    ).values(),
  ];
}

function shareIn(text: string) {
  const percent = readPercent(text);
  if (percent !== undefined) return Math.min(percent, 1);
  return SHARES.find(([words]) => words.test(text))?.[1];
}

export function readIntent(
  message: string,
  { held, listed }: { held: Known[]; listed: Known[] }
): Intent {
  const text = message.toLowerCase();
  const heldNamed = findNamedStocks(text, held).map(
    ({ stock }) => stock.symbol
  );
  const anyNamed = findNamedStocks(text, [...held, ...listed]);
  const outsider = anyNamed.find(
    ({ stock }) => !heldNamed.includes(stock.symbol)
  );

  if (WORDS.confirm.test(text)) return { kind: "confirm" };
  if (WORDS.close.test(text)) return { kind: "close" };
  if (WORDS.rebalance.test(text)) return { kind: "rebalance" };
  if (WORDS.deleteIt.test(text)) return { kind: "delete" };
  if (WORDS.changeStocks.test(text)) return { kind: "change-stocks" };
  if (WORDS.changeRules.test(text) && !anyNamed.length)
    return { kind: "change-rules" };

  if (WORDS.sell.test(text)) {
    const named = heldNamed.length ? undefined : outsider?.word;
    return {
      kind: "sell",
      symbols: heldNamed,
      named,
      share: shareIn(text),
      isEverything: WORDS.everything.test(text),
    };
  }

  if (WORDS.takeOut.test(text))
    return { kind: "take-out-cash", amount: readAmount(text) };

  if (anyNamed.length && WORDS.buyMore.test(text)) {
    const [first] = heldNamed.length ? heldNamed : [undefined];
    return {
      kind: "more-of",
      symbol: first,
      named: first ? undefined : outsider?.word,
      target: readPercent(text),
    };
  }

  if (WORDS.changeRules.test(text)) return { kind: "change-rules" };
  if (WORDS.addFunds.test(text) && !WORDS.rules.test(text))
    return { kind: "add-funds", amount: readAmount(text) };
  if (WORDS.rules.test(text)) return { kind: "rules" };
  if (WORDS.research.test(text)) return { kind: "research" };
  if (WORDS.cash.test(text)) return { kind: "cash" };
  if (WORDS.holdings.test(text) || heldNamed.length)
    return { kind: "holdings", symbols: heldNamed };
  if (WORDS.standing.test(text)) return { kind: "standing" };
  if (WORDS.help.test(text)) return { kind: "help" };
  return { kind: "unknown" };
}
