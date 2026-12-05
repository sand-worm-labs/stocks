import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";

const strategyId = z.string();

// Ending a strategy: closing it, putting it in the trash and taking it out again
export function addRemovalTools(server: McpServer, api: Api) {
  addTool(
    server,
    "close_strategy",
    "End a strategy that is trading: everything it holds is sold at today's prices and the cash is taken out, so nothing is left in it. It is then closed: kept to read, and it can be deleted. Do this before delete_strategy for one that holds money. Ask the person first: it sells everything.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/close`)
  );

  addTool(
    server,
    "delete_strategy",
    "Put a strategy in the trash, with its chat. It is kept for 30 days and can be put back with restore_strategy. A strategy that is still trading is refused: close_strategy first. The Sandworm notebook it was researched in stays in the person's Sandworm workspace.",
    { strategyId },
    input => api.delete(`/strategies/${path(input.strategyId)}`)
  );

  addTool(
    server,
    "restore_strategy",
    "Put a strategy back from the trash, exactly as it was.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/restore`)
  );

  addTool(
    server,
    "list_trash",
    "The strategies this person has deleted, with the day each will be deleted for good.",
    {},
    () => api.get("/strategies/trash")
  );

  addTool(
    server,
    "purge_strategy",
    "Delete a strategy that is in the trash FOR GOOD, with its chat, activity and ledger. It can't be undone. Only do it when the person has asked for exactly this; `confirmName` has to be the strategy's exact name.",
    { strategyId, confirmName: z.string().min(1).max(200) },
    ({ strategyId: id, confirmName }) =>
      api.post(`/strategies/${path(id)}/purge`, { confirmName })
  );
}
