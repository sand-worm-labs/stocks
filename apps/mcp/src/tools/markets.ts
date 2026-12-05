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
    "get_market_summary",
    "How many stocks are listed and buyable, the themes they fall in, and the categories they are grouped into.",
    {},
    () => api.get("/markets/summary")
  );
}
