import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import { MAX_CHOSEN_STOCKS, MAX_FINDINGS } from "../../constants";
import {
  focusInputSchema,
  ruleInputSchema,
  type Emit,
  type RuleInput,
} from "./design-events";
import { groupsOf, searchStocks, type MarketStock } from "../../lib/market";
import { cleaned, problemWith } from "./rule-check";
import { namesStocks, withBaseSymbols } from "./rule-stocks";

// The tools the model designs a strategy with. None of them reaches the app: each is one step, passed straight on to the person's page
// as it is taken, so they watch the strategy being made. The API keeps each step and checks it again.

// What the model is told when the stocks on Base can't be read, so it says so instead of guessing tickers
const NO_MARKET =
  "The stocks on Base couldn't be loaded just now. Don't choose stocks; say in the note that the stocks couldn't be checked.";

/// The stocks a model chose that are on Base, written as Base writes them (AAPLc), and the ones it named that aren't. A model may write a
/// ticker in any case.
export function checkChosen(symbols: string[], stocks: MarketStock[]) {
  const onBase = (symbol: string) =>
    stocks.find(
      stock => stock.symbol.toLowerCase() === symbol.trim().toLowerCase()
    )?.symbol;
  const found = symbols
    .map(onBase)
    .filter((symbol): symbol is string => Boolean(symbol));
  const notFound = symbols.filter(symbol => !onBase(symbol));
  return { found: [...new Set(found)], notFound };
}

/// The design tools for one run, each passing its step to `emit`. `market` is the stocks on Base, read once when first asked for.
export function designTools(emit: Emit, market: () => Promise<MarketStock[]>) {
  const taken: RuleInput[] = [];
  let chosen: string[] = [];
  let findings = 0;
  const stocksOrNothing = () => market().catch(() => undefined);

  // A rule that names stocks is held to the ones on Base before it is passed on
  async function checked(rule: RuleInput) {
    const problem = problemWith(rule, taken);
    if (problem) return { problem };
    if (!namesStocks(rule)) return { rule };

    const stocks = await stocksOrNothing();
    if (!stocks) return { problem: "The stocks it names couldn't be checked." };
    const onBase = stocks.map(({ symbol }) => symbol);
    return withBaseSymbols(rule, onBase, chosen);
  }

  return {
    set_name: createTool({
      id: "set_name",
      description:
        "Name the strategy: a short title, two to five words, that says what it invests in. Call it first.",
      inputSchema: z.object({ name: z.string().min(2).max(60) }),
      execute: async ({ name }) => {
        emit({ type: "name", name: name.trim() });
        return "Named.";
      },
    }),

    set_focus: createTool({
      id: "set_focus",
      description:
        "Say what the strategy is for, how long, and what the person wants to invest in and keep out, as they meant it.",
      inputSchema: focusInputSchema,
      execute: async focus => {
        emit({ type: "focus", focus });
        return "Focus set.";
      },
    }),

    add_finding: createTool({
      id: "add_finding",
      description: `Show the person one thing your web research found about their idea, with the link of the page it came from. Call it once a finding, at most ${MAX_FINDINGS} times, before you write any rule.`,
      inputSchema: z.object({
        text: z.string().min(1).max(400).describe("One or two plain sentences"),
        url: z
          .string()
          .max(500)
          .regex(/^https?:\/\/\S+$/)
          .describe("A link web_search or web_scrape_as_markdown gave you"),
      }),
      execute: async ({ text, url }) => {
        if (findings >= MAX_FINDINGS)
          return "Not added. That is enough research.";
        findings += 1;
        emit({ type: "finding", text: text.trim(), url });
        return "Shown.";
      },
    }),

    search_stocks: createTool({
      id: "search_stocks",
      description:
        "Search the stocks that can be bought on Base, by ticker, company name, sector, category or what the company does. Search once for each thing the person wants, in the words most likely to be there: for social stocks, try social media, then the companies, such as Meta or Reddit.",
      inputSchema: z.object({ query: z.string().min(1).max(40) }),
      execute: async ({ query }) => {
        const stocks = await stocksOrNothing();
        if (!stocks) return NO_MARKET;
        const found = searchStocks(stocks, query);
        emit({ type: "search", query: query.trim(), found: found.length });
        if (found.length) return { found };
        return {
          found,
          note: "Nothing matched. Try other words, a company you know of, or one of these groups.",
          groups: groupsOf(stocks),
        };
      },
    }),

    choose_stocks: createTool({
      id: "choose_stocks",
      description: `Choose the stocks the strategy tests, by ticker, from what search_stocks found: only ones that fit what the person meant, at most ${MAX_CHOSEN_STOCKS}. Call it once, after searching. Choose none if nothing on Base fits, and say so in the note.`,
      inputSchema: z.object({
        symbols: z.array(z.string().min(1).max(12)).max(MAX_CHOSEN_STOCKS),
        reason: z
          .string()
          .max(400)
          .describe("One sentence on why these fit the idea"),
      }),
      execute: async ({ symbols, reason }) => {
        const stocks = await stocksOrNothing();
        if (!stocks) return NO_MARKET;
        const { found, notFound } = checkChosen(symbols, stocks);
        if (notFound.length)
          return `Not chosen. These aren't on Base: ${notFound.join(", ")}. Choose only tickers search_stocks found.`;
        chosen = found;
        emit({ type: "stocks", symbols: found, reason: reason.trim() });
        return "Chosen.";
      },
    }),

    add_rule: createTool({
      id: "add_rule",
      description:
        "Add one rule. Call once a rule. One of each kind, except limit-buy and limit-sell (one a stock) and condition, buy-when, sell-when and sell-on-fall (each different one). Rules that stop a buy: budget (the USDC to invest), max-weight (the most of the money in one stock), min-liquidity (the least a stock's pool must hold), max-per-buy, max-invested (the most put in altogether), limit-buy (buy a stock at this price or less), buy-dip (buy only this far below the high of the last days), buy-when (buy only while a condition is true), condition (never, or only, buy while it is true), schedule (buy only on set days; add it only when the person says when). approval: ask the person before buying. Rules that say when to sell, which the person then signs: stop-loss, take-profit, portfolio-stop (the whole strategy), trailing-stop (a fall from its high since bought), limit-sell (at this price or more), sell-by (a date), sell-on-fall (a fall over some trading days, and how much to sell), sell-when (a condition). min-hold: the days they mean to hold.",
      inputSchema: ruleInputSchema,
      execute: async rule => {
        const result = await checked(rule);
        if ("problem" in result) return `Not added. ${result.problem}`;
        const added = cleaned(result.rule);
        taken.push(added);
        emit({ type: "rule", rule: added });
        return "Added.";
      },
    }),

    add_note: createTool({
      id: "add_note",
      description:
        "Tell the person, in one or two sentences, how you read their idea and anything about the stocks they should know. Call it last.",
      inputSchema: z.object({ text: z.string().min(1).max(400) }),
      execute: async ({ text }) => {
        emit({ type: "note", text: text.trim() });
        return "Noted.";
      },
    }),
  };
}
