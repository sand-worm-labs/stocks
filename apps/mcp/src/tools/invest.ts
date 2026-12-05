import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

// Baskets and funds people can put money into. Reading only: money moves with the person's own wallet, in the app.
export function addInvestTools(server: McpServer, api: Api) {
  addTool(
    server,
    "list_investments",
    "What can be invested in: deployed public baskets (ETFs), the person's own private baskets, and strategies published as funds, each with its contract address and stocks. Investing, publishing and deploying are done by the person on the app's Invest page, where their wallet signs: say so, and never say you did it. All test money.",
    {},
    () => api.get("/invest")
  );

  addTool(
    server,
    "get_investment",
    "One basket or fund from list_investments: its stocks, what it holds in test USDC and, with the person's wallet address, what is theirs in it, what is waiting to become shares and what is ready to collect.",
    {
      address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
      wallet: z
        .string()
        .regex(/^0x[a-fA-F0-9]{40}$/)
        .optional(),
    },
    ({ address, wallet }) =>
      api.get(
        wallet
          ? `/invest/${path(address)}?wallet=${path(wallet)}`
          : `/invest/${path(address)}`
      )
  );
}
