import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

// Baskets, funds and private vaults money can go into. Reading only: money moves with the person's own wallet, in the app.
export function addInvestTools(server: McpServer, api: Api) {
  addTool(
    server,
    "list_investments",
    "What can be invested in: deployed public baskets (ETFs), the person's own private baskets, their private vaults (a strategy on chain for them alone), and strategies published as funds, each with its contract address and stocks. Investing, publishing, making a vault, deploying and allowing a vault that asks first to buy are done by the person on the app's Invest page, where their wallet signs: say so, and never say you did it. All test money.",
    {},
    () => api.get("/invest")
  );

  addTool(
    server,
    "get_investment",
    "One basket, fund or vault from list_investments: its stocks, what it holds in test USDC and, with the person's wallet address, what is theirs in it, what is waiting to become shares, what is ready to collect and what a vault is holding back until they allow it to buy (`toAllow`).",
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
