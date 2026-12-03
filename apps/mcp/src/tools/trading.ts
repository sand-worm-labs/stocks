import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

const strategyId = z.string();

// What can be done to a strategy that is trading. Buying, and anything that trades a strategy bought from the person's wallet, is signed by that
// wallet in the app, which an agent can't do for them, so there is no tool that buys. These act on simulated strategies, started before buys
// used real test USDC, and the app refuses them for anything else.
export function addTradingTools(server: McpServer, api: Api) {
  addTool(
    server,
    "change_funds",
    "Take cash out of a simulated strategy. Putting money in (`add`) is refused: it is real test USDC, which only the person can send, with Add funds on the strategy's page in the app.",
    {
      strategyId,
      direction: z.enum(["add", "remove"]),
      amount: z.number().positive().max(100_000),
    },
    ({ strategyId: id, ...funds }) =>
      api.post(`/strategies/${path(id)}/funds`, funds)
  );

  addTool(
    server,
    "sell",
    "Sell a share of a simulated strategy's stocks at today's price. share is above 0 and up to 1 (1 is all of it). Name symbols to sell only those, or leave them out to sell from everything it holds.",
    {
      strategyId,
      symbols: z.array(z.string().max(20)).max(50).optional(),
      share: z.number().gt(0).max(1),
    },
    ({ strategyId: id, ...sale }) =>
      api.post(`/strategies/${path(id)}/sell`, sale)
  );

  addTool(
    server,
    "preview_rebalance",
    [
      "What putting a strategy that trades on testnet back inside its band and its cap would trade: the stocks over their cap or drifted past their band, what would be sold and bought, the fees, and each stock's share before and after. Nothing is traded.",
      "`plan.isNeeded: false` means every stock is already inside; there is then no approval. Otherwise `approval` is what `rebalance` needs. It runs out in ten minutes and stops working the moment the strategy changes.",
    ].join(" "),
    { strategyId },
    ({ strategyId: id }) =>
      api.post(`/strategies/${path(id)}/rebalance/preview`)
  );

  addTool(
    server,
    "rebalance",
    "Make the trades preview_rebalance showed, at today's prices. Needs that preview's `approval`; refused if it has run out, is for something else, or the strategy has changed since. Only after the person has seen the preview and said yes.",
    { strategyId, approval: z.string().max(2000) },
    ({ strategyId: id, approval }) =>
      api.post(`/strategies/${path(id)}/rebalance`, { approval })
  );

  addTool(
    server,
    "preview_switch",
    [
      "Not available for now, and refused: switching started the revision with simulated money. Tell the person to close the old strategy in the app and buy the revision there.",
      "What starting a revision (see revise_strategy) with the money of the strategy it was made from would do: everything the old one holds sold at today's prices, what comes of it spent on the revision's stocks, the fees, and what stays with the person. strategyId is the revision, which has to have its research done. Nothing is traded.",
      "`approval` is what `switch_to_revision` needs.",
    ].join(" "),
    { strategyId },
    ({ strategyId: id }) => api.post(`/strategies/${path(id)}/switch/preview`)
  );

  addTool(
    server,
    "switch_to_revision",
    "Not available for now, and refused, as preview_switch is. Closes the strategy a revision was made from, selling everything it holds, and starts the revision with what came of it. Needs preview_switch's `approval`. Both strategies are checked before either is changed. Only after the person has seen the preview and said yes.",
    { strategyId, approval: z.string().max(2000) },
    ({ strategyId: id, approval }) =>
      api.post(`/strategies/${path(id)}/switch`, { approval })
  );
}
