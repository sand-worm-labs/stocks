import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"

import { addTool, path } from "../tool"
import type { Api } from "../api"

const strategyId = z.string()

// What a person does once a strategy is ready: start it, put money in or take it out, sell. Starting with a wallet rests on a signature from
// the person's own wallet, which the app checks on the chain; an agent can pass one the person has made but can't make one, so nothing here
// lets it spend money the person hasn't approved. Funds and sales are testnet trading only, and the app refuses them for anything else.
export function addTradingTools(server: McpServer, api: Api) {
  addTool(
    server,
    "start_trading",
    [
      "Start a ready strategy trading. mode 'testnet' moves no money.",
      "mode 'live' trades the person's own USDC from their wallet, and needs the wallet's address, an expiry and the signature of the approval the person signed in the app for up to this amount; without them it is refused.",
    ].join(" "),
    {
      strategyId,
      mode: z.enum(["testnet", "live"]),
      amount: z.number().positive().finite(),
      address: z.string().optional(),
      expires: z.string().optional(),
      signature: z.string().optional(),
    },
    ({ strategyId: id, ...trade }) => api.post(`/strategies/${path(id)}/trade`, trade)
  )

  addTool(
    server,
    "change_funds",
    "Put test money into a strategy that is trading (it is spread over the stocks that have room) or take cash out of it. Up to 100,000 USDC at a time.",
    { strategyId, direction: z.enum(["add", "remove"]), amount: z.number().positive().max(100_000) },
    ({ strategyId: id, ...funds }) => api.post(`/strategies/${path(id)}/funds`, funds)
  )

  addTool(
    server,
    "sell",
    "Sell a share of a trading strategy's stocks at today's price. share is above 0 and up to 1 (1 is all of it). Name symbols to sell only those, or leave them out to sell from everything it holds.",
    { strategyId, symbols: z.array(z.string().max(20)).max(50).optional(), share: z.number().gt(0).max(1) },
    ({ strategyId: id, ...sale }) => api.post(`/strategies/${path(id)}/sell`, sale)
  )

  addTool(
    server,
    "preview_rebalance",
    [
      "What putting a strategy that trades on testnet back inside its band and its cap would trade: the stocks over their cap or drifted past their band, what would be sold and bought, the fees, and each stock's share before and after. Nothing is traded.",
      "`plan.isNeeded: false` means every stock is already inside; there is then no approval. Otherwise `approval` is what `rebalance` needs. It runs out in ten minutes and stops working the moment the strategy changes.",
    ].join(" "),
    { strategyId },
    ({ strategyId: id }) => api.post(`/strategies/${path(id)}/rebalance/preview`)
  )

  addTool(
    server,
    "rebalance",
    "Make the trades preview_rebalance showed, at today's prices. Needs that preview's `approval`; refused if it has run out, is for something else, or the strategy has changed since. Only after the person has seen the preview and said yes.",
    { strategyId, approval: z.string().max(2000) },
    ({ strategyId: id, approval }) => api.post(`/strategies/${path(id)}/rebalance`, { approval })
  )

  addTool(
    server,
    "preview_switch",
    [
      "What starting a revision (see revise_strategy) with the money of the strategy it was made from would do: everything the old one holds sold at today's prices, what comes of it spent on the revision's stocks, the fees, and what stays with the person. strategyId is the revision, which has to have its research done. Nothing is traded.",
      "`approval` is what `switch_to_revision` needs.",
    ].join(" "),
    { strategyId },
    ({ strategyId: id }) => api.post(`/strategies/${path(id)}/switch/preview`)
  )

  addTool(
    server,
    "switch_to_revision",
    "Close the strategy a revision was made from, selling everything it holds, and start the revision with what came of it. Needs preview_switch's `approval`. Both strategies are checked before either is changed. Only after the person has seen the preview and said yes.",
    { strategyId, approval: z.string().max(2000) },
    ({ strategyId: id, approval }) => api.post(`/strategies/${path(id)}/switch`, { approval })
  )
}
