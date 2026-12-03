import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import { MAX_CHOSEN_STOCKS } from "../../constants";
import {
  focusInputSchema,
  ruleInputSchema,
  type Emit,
  type RuleInput,
} from "./design-events";
import { groupsOf, searchStocks, type MarketStock } from "../../lib/market";
import { RULE_TYPE } from "./rules.constants";

// The tools the model designs a strategy with. None of them reaches the app: each is one step, passed straight on to the person's page
// as it is taken, so they watch the strategy being made. The API keeps each step and checks it again.

const NEEDS_AMOUNT = new Set<RuleInput["type"]>([
  RULE_TYPE.budget,
  RULE_TYPE.minLiquidity,
]);
const NEEDS_LIMIT = new Set<RuleInput["type"]>([
  RULE_TYPE.maxWeight,
  RULE_TYPE.stopLoss,
  RULE_TYPE.takeProfit,
  RULE_TYPE.portfolioStop,
]);
// Every limit is a fraction of at most 100%, except a take profit, which can be a rise of several times
const MOST_LIMIT = { [RULE_TYPE.takeProfit]: 10 } as Partial<
  Record<RuleInput["type"], number>
>;

// What a schedule is missing for how often it says it buys
function problemWithSchedule({
  every,
  weekdays,
  day,
  month,
  interval,
  from,
}: RuleInput) {
  if (!every)
    return "A schedule rule needs every: day, week, month, quarter or year.";
  if (every === "week" && !weekdays?.length) {
    return "A weekly schedule needs weekdays, as numbers: 1 is Monday.";
  }
  if ((every === "month" || every === "quarter") && !day) {
    return `A ${every} schedule needs a day of the month.`;
  }
  if (every === "year" && (!day || !month)) {
    return "A yearly schedule needs a month and a day.";
  }
  if ((interval ?? 1) > 1 && !from) {
    return "A schedule with interval over 1 needs from: the date to count from.";
  }
  return undefined;
}

/// What is wrong with a rule as written, said so the model can fix it, or
/// nothing when it is right
export function problemWith(rule: RuleInput, taken: Set<RuleInput["type"]>) {
  if (taken.has(rule.type)) {
    return `There is already a ${rule.type} rule. A strategy has one of each kind.`;
  }
  if (rule.type === RULE_TYPE.schedule) return problemWithSchedule(rule);
  if (NEEDS_AMOUNT.has(rule.type) && !rule.amount) {
    return `A ${rule.type} rule needs an amount in USDC.`;
  }
  if (!NEEDS_LIMIT.has(rule.type)) return undefined;
  if (!rule.limit) return `A ${rule.type} rule needs a limit, as a fraction.`;
  const most = MOST_LIMIT[rule.type] ?? 1;
  if (rule.limit > most) {
    return `A ${rule.type} limit is a fraction: 0.2 is 20%, and it can't be over ${most}.`;
  }
  return undefined;
}

function cleanedSchedule({
  type,
  every,
  interval,
  weekdays,
  day,
  month,
  from,
}: RuleInput): RuleInput {
  const isCounted = (interval ?? 1) > 1;
  const isByDate = every === "month" || every === "quarter" || every === "year";
  return {
    type,
    every,
    ...(isCounted ? { interval, from } : {}),
    ...(every === "week" ? { weekdays } : {}),
    ...(isByDate ? { day } : {}),
    ...(every === "year" ? { month } : {}),
  };
}

// Only what the type uses is passed on, so a stray amount on a limit rule never reaches the API
function cleaned(rule: RuleInput): RuleInput {
  const { type, amount, limit } = rule;
  if (type === RULE_TYPE.schedule) return cleanedSchedule(rule);
  if (NEEDS_AMOUNT.has(type)) return { type, amount };
  if (NEEDS_LIMIT.has(type)) return { type, limit };
  return { type };
}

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
  const taken = new Set<RuleInput["type"]>();
  const stocksOrNothing = () => market().catch(() => undefined);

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
        emit({ type: "stocks", symbols: found, reason: reason.trim() });
        return "Chosen.";
      },
    }),

    add_rule: createTool({
      id: "add_rule",
      description:
        "Add one rule. Call once a rule, one of each kind at most. budget: the USDC to invest. max-weight: the most of the money in one stock. min-liquidity: the least a stock's pool must hold, in USDC. approval: ask the person before buying. stop-loss: sell a stock that falls this far. take-profit: sell a stock that rises this far. portfolio-stop: sell everything if the whole strategy falls this far. schedule: buy only on set days, such as every Monday, monthly or yearly; add it only when the person says when to trade.",
      inputSchema: ruleInputSchema,
      execute: async rule => {
        const problem = problemWith(rule, taken);
        if (problem) return `Not added. ${problem}`;
        taken.add(rule.type);
        emit({ type: "rule", rule: cleaned(rule) });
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
