import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

const MAX_BASKET_STOCKS = 500;

// A basket in full, as saving one takes it
const basket = {
  name: z.string().min(1).max(60),
  symbol: z.string().min(2).max(11).describe("Letters and digits only"),
  visibility: z
    .enum(["private", "public"])
    .describe("Ask the person. Public means anyone could invest (an ETF)."),
  weighting: z.enum(["equal", "liquidity", "custom"]),
  stocks: z
    .array(
      z.object({
        symbol: z.string().max(16),
        weight: z.number().positive().optional(),
      })
    )
    .min(1)
    .max(MAX_BASKET_STOCKS)
    .describe(
      "Tickers or token symbols from list_stocks. `weight` only for custom weighting: numbers relative to each other."
    ),
};

// Baskets: many stocks held together as one token. Designed here; the person deploys one from the app's Invest page.
export function addBasketTools(server: McpServer, api: Api) {
  addTool(
    server,
    "list_baskets",
    "The person's basket drafts, each with its name, symbol, who could invest, weighting and how many stocks it holds. get_basket has the stocks of one.",
    {},
    () => api.get("/baskets")
  );

  addTool(
    server,
    "get_basket",
    "One basket draft with every stock and its share of the basket.",
    { basketId: z.string().max(100) },
    ({ basketId }) => api.get(`/baskets/${path(basketId)}`)
  );

  addTool(
    server,
    "create_basket",
    `Saves a new basket draft of up to ${MAX_BASKET_STOCKS} stocks. No money moves and nothing is deployed: say so, and that they deploy it on the app's Invest page. Take stocks from list_stocks (buyableOnly true), and never pad the list to reach a number.`,
    basket,
    input => api.post("/baskets", input)
  );

  addTool(
    server,
    "update_basket",
    "Changes a basket draft. Give the whole basket as it should be: what is left out of `stocks` is removed. Read it with get_basket first.",
    { basketId: z.string().max(100), ...basket },
    ({ basketId, ...input }) => api.put(`/baskets/${path(basketId)}`, input)
  );

  addTool(
    server,
    "delete_basket",
    "Deletes a basket draft for good. Only when the person asked.",
    { basketId: z.string().max(100) },
    ({ basketId }) => api.delete(`/baskets/${path(basketId)}`)
  );
}
