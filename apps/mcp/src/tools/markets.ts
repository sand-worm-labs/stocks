import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

type Stock = {
  symbol: string;
  name: string;
  price?: number;
  liquidity?: number;
  sector?: string;
  industry?: string;
  isBuyable?: boolean;
};

// Only what choosing between stocks takes: the whole record of every stock is far more than a model can usefully read
const toStockSummary = (stock: Stock) => {
  const { symbol, name, price, liquidity, sector, industry, isBuyable } = stock;
  return { symbol, name, price, liquidity, sector, industry, isBuyable };
};

const weight = z.number().int().min(0).max(2).optional();

// The markets pages: which stocks there are, what each costs and how easily it can be bought, and one stock in full.
export function addMarketTools(server: McpServer, api: Api) {
  addTool(
    server,
    "list_stocks",
    "Every stock on offer on Base, whatever any strategy is about, each with its price, liquidity (how much its pool holds), sector and industry. Look here before saying a company isn't on Base or can't be bought. `theme` keeps one company, by name or ticker, or one kind of company ('fast food', 'pharma'). Pass buyableOnly true for a long list; leave it out when asking about a company or kind, so one that is listed with no token to buy yet is still seen. get_stock tells everything about one.",
    {
      buyableOnly: z.boolean().optional(),
      theme: z.string().max(40).optional(),
    },
    async ({ buyableOnly, theme }) => {
      const search = theme ? `?theme=${encodeURIComponent(theme)}` : "";
      const stocks = (await api.get(`/markets/stocks${search}`)) as Stock[];
      return stocks
        .filter(stock => (buyableOnly ? stock.isBuyable : true))
        .map(toStockSummary);
    }
  );

  addTool(
    server,
    "get_stock",
    "One stock in full: who issues it, how it is owned, when it trades, its sources and what is known about it, and its price history. Only for a stock that can be bought.",
    { symbol: z.string().max(20) },
    ({ symbol }) => api.get(`/markets/stocks/${path(symbol)}`)
  );

  addTool(
    server,
    "measure_stocks",
    "How up to 12 stocks have behaved, from their daily closes: each one's 12-month return (leaving out the latest month), distance from its 200-day average, yearly swings and worst fall of the last year, how much they move together; from each company's SEC filings, its gross profit for each dollar of assets (`quality`) and earnings for each dollar of its price (`earningsYield`); how its sales and earnings grew on the year before (`salesGrowth`, `earningsGrowth`) and the part of its assets it owes (`owed`); `insiders` (what directors and officers bought and sold on the market in 90 days; missing when not read yet or not filed, so say that); its `scorecard` (out of 100 overall and for price, business, value, insiders and news, on fixed scales worked out by code); its `warnings` (serious filed events, and this month's headlines of trouble) and `goodNews` (this month's headlines that may help it), each with a link (tell the person, quote headlines without summarising the article, credit its `via`, and where isFilingsChecked or isNewsChecked is false say it was not checked); and `methods`: the only ways of splitting money, ranking and limiting losses that may be suggested, each with its evidence, when it fails and the rule that sets it. Use it before suggesting any of them, say when a method fails beside it, and never rank or score stocks yourself: give the scorecard's marks as they are and say which parts they came from. `weights` changes how much each part counts, as the person wishes (0 not counted, 1, 2 twice over); news counts 0 unless they ask for it, as nothing shows yet that counting it helps. These describe the past and are never a forecast or a chance of profit. A method is set only when the person says yes, with add_rule.",
    {
      symbols: z.array(z.string().max(20)).min(1).max(12),
      weights: z
        .object({
          price: weight,
          business: weight,
          value: weight,
          insiders: weight,
          news: weight,
        })
        .optional(),
    },
    ({ symbols, weights = {} }) => {
      const asked = new URLSearchParams({ symbols: symbols.join(",") });
      const weighting = Object.entries(weights)
        .map(([part, counts]) => `${part}:${counts}`)
        .join(",");
      if (weighting) asked.set("weights", weighting);
      return api.get(`/markets/measures?${asked}`);
    }
  );

  addTool(
    server,
    "get_market_summary",
    "How many stocks are listed and buyable, the themes they fall in, and the categories they are grouped into.",
    {},
    () => api.get("/markets/summary")
  );
}
