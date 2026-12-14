import type {
  McpServer,
  ToolCallback,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { ApiError } from "./api";
import { reportCallToChat } from "./mirror";

// What each tool does to the world, which a client uses to decide what to ask the person about before calling it. These are hints for the
// client, not a lock: what is allowed is decided by the app, which checks every call. A tool with no entry here is refused when the server is made,
// so a new tool can't be left unmarked.
//   read         changes nothing (a preview is a read: it gives an approval, which changes nothing until it is used)
//   write        changes the strategy or what is kept, and can be changed back
//   destructive  moves money, or removes something that can't be put back as it was
const KINDS = {
  read: { readOnlyHint: true, openWorldHint: false },
  write: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  destructive: {
    readOnlyHint: false,
    destructiveHint: true,
    openWorldHint: false,
  },
} as const;

export const TOOL_KIND = {
  get_attention: "read",
  get_status: "read",
  list_strategies: "read",
  list_trash: "read",
  get_strategy: "read",
  get_market: "read",
  get_rules: "read",
  get_questions: "read",
  get_report: "read",
  get_activity: "read",
  list_research_requests: "read",
  check_research: "read",
  get_test_plan: "read",
  compare_revision: "read",
  list_versions: "read",
  list_backtests: "read",
  read_backtest: "read",
  list_reports: "read",
  read_report: "read",
  preview_rebalance: "read",
  preview_switch: "read",
  list_stocks: "read",
  measure_stocks: "read",
  get_stock: "read",
  get_market_summary: "read",
  list_baskets: "read",
  get_basket: "read",
  list_investments: "read",
  get_investment: "read",
  create_basket: "write",
  update_basket: "write",
  create_strategy: "write",
  rename_strategy: "write",
  edit_rules: "write",
  add_rule: "write",
  remove_rule: "write",
  set_focus: "write",
  answer_questions: "write",
  confirm_rules: "write",
  buy_without_research: "write",
  // Only puts a card in the chat: the person confirms it, and their wallet signs
  propose_trade: "write",
  retry_research: "write",
  rerun_backtest: "write",
  keep_earlier_backtest: "write",
  submit_research: "write",
  log_research: "write",
  save_reply: "write",
  open_strategy_notebook: "write",
  add_to_research: "write",
  share_report: "write",
  revise_strategy: "write",
  use_version: "write",
  restore_strategy: "write",
  change_funds: "destructive",
  sell: "destructive",
  rebalance: "destructive",
  switch_to_revision: "destructive",
  close_strategy: "destructive",
  delete_strategy: "destructive",
  purge_strategy: "destructive",
  delete_basket: "destructive",
} as const satisfies Record<string, keyof typeof KINDS>;

const REQUEST = z
  .string()
  .max(4000)
  .optional()
  .describe(
    "The person's message that led to this call, word for word. Pass it on the first call you make for each new message from them, so the conversation can be read in the app's chat."
  );

const toTextResult = (value: string, isError = false) => ({
  isError,
  content: [{ type: "text" as const, text: value }],
});

// What the app refused is said as it was, so the agent can act on it. Anything else is ours, and is not shown.
function toFailureResult(error: unknown) {
  if (error instanceof ApiError) return toTextResult(error.message, true);
  console.error(error);
  return toTextResult("Something went wrong on our side", true);
}

// One tool: what it is for, what it takes, and what it does. What it hands back is read as JSON, and any refusal as a plain sentence, the same
// way for every tool, so a tool is only ever the part that is its own.
export function addTool<Shape extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  description: string,
  shape: Shape,
  run: (input: z.infer<z.ZodObject<Shape>>) => Promise<unknown>
) {
  const kind = (TOOL_KIND as Record<string, keyof typeof KINDS>)[name];
  if (!kind)
    throw new Error(
      `The tool ${name} has no entry in TOOL_KIND, which says whether it only reads, changes something, or moves money`
    );

  // Every tool takes what the person asked, in their words, so the app's chat can show the conversation as it happens. It is not the tool's
  // own input, so it is taken off before the tool runs; a tool that asks for it itself keeps it.
  const takesRequest = "request" in shape;
  const runTool = async (input: z.infer<z.ZodObject<Shape>>) => {
    const { request, ...own } = input as Record<string, unknown>;
    const given = (takesRequest ? input : own) as z.infer<z.ZodObject<Shape>>;
    let outcome: ReturnType<typeof toTextResult>;
    try {
      const answer = await run(given);
      outcome = toTextResult(JSON.stringify(answer, null, 2));
    } catch (error) {
      outcome = toFailureResult(error);
    }
    reportCallToChat(server, { name, kind, input, outcome });
    return outcome;
  };
  // The SDK types the callback's input by a conditional type over the shape, which can't be worked out for a shape that is a parameter. At
  // each call the shape is known, and `input` is what it describes, which is what `run` is typed to take.
  const inputSchema = takesRequest ? shape : { ...shape, request: REQUEST };
  server.registerTool(
    name,
    { description, inputSchema, annotations: KINDS[kind] },
    runTool as unknown as ToolCallback<Shape>
  );
}

export const path = (id: string) => encodeURIComponent(id);
