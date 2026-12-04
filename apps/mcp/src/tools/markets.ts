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
const brief = (stock: Stock) => {
  const { symbol, name, price, liquidity, sector, industry, isBuyable } = stock;
  return { symbol, name, price, liquidity, sector, industry, isBuyable };
};

const isOfTheme = ({ name, sector, industry }: Stock, theme: string) =>
  [name, sector, industry].some(words =>
    words?.toLowerCase().includes(theme.toLowerCase())
  );

// The markets pages: which stocks there are, what each costs and how easily it can be bought, and one stock in full.
export function addMarketTools(server: McpServer, api: Api) {
  addTool(
    server,
    "list_stocks",
    "The stocks on offer, each with its price, liquidity (how much its pool holds), sector and industry. Pass buyableOnly true unless the person asks about ones with no token to buy yet: it is a far shorter list. `theme` keeps those whose name, sector or industry says it. get_stock tells everything about one.",
    {
      buyableOnly: z.boolean().optional(),
      theme: z.string().max(40).optional(),
    },
    async ({ buyableOnly, theme }) => {
      const stocks = (await api.get("/markets/stocks")) as Stock[];
      return stocks
        .filter(stock => (buyableOnly ? stock.isBuyable : true))
        .filter(stock => (theme ? isOfTheme(stock, theme) : true))
        .map(brief);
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
