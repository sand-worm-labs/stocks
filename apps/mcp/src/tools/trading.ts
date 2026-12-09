import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

const strategyId = z.string();

// What can be done to a strategy that is trading. Buying, and anything that trades a strategy bought from the person's wallet, is signed by that
// wallet, which an agent can't do for them. `propose_trade` is how it is asked for: it puts the trade in the chat as a card the person confirms
// with one press, and their wallet then signs it. The tools after it act on simulated strategies, started before buys used real test USDC, and
// the app refuses them for anything else.
export function addTradingTools(server: McpServer, api: Api) {
  addTool(
    server,
    "propose_trade",
    [
      "Set up a trade for the person to confirm, and do it whenever they ask to buy, trade, add money, sell, close or rebalance. Nothing is traded and nothing is signed by you: the trade appears in their chat as a card with the amounts, they press one button and their wallet asks them to sign, at the prices of that moment.",
      "`action` is buy (starts a strategy that is ready to buy, or puts more into one that is trading), sell, close (sells everything and ends it) or rebalance (sells what has drifted past its band or its cap and spends what that frees on what is under its target; the cap is never bought past, and nothing is needed but the action).",
      "For buy, `amount` is the USDC to put in, as the person said it; leave it out to buy a strategy that is ready for its whole budget, which is the most it can take. For sell, `symbols` names the stocks to sell (all of what it holds when left out) and `share` is how much of them, above 0 and up to 1 (1 is all).",
      "If the strategy can't be traded that way (it isn't ready, the amount is over its budget, it holds nothing) the answer says why instead and no card is made: tell the person that, in their words. After a card is made it shows in the chat just above your reply: say in one short sentence that it is the card above waiting for their confirm, and don't repeat its numbers.",
    ].join(" "),
    {
      strategyId,
      action: z.enum(["buy", "sell", "close", "rebalance"]),
      amount: z.number().positive().max(100_000).optional(),
      symbols: z.array(z.string().max(20)).max(50).optional(),
      share: z.number().gt(0).max(1).optional(),
    },
    ({ strategyId: id, ...trade }) =>
      api.post(`/strategies/${path(id)}/agent/trades`, trade)
  );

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
