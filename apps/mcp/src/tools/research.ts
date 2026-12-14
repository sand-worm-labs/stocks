import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { endSession, getCurrentStrategyId, rememberStrategy } from "../mirror";
import { researchResultSchema } from "../research-result";
import { addTool, path } from "../tool";
import { ApiError, type Api } from "../api";

const strategyId = z.string();

// The settings of a test, as the API takes them
const testSettings = {
  periodDays: z.number().int().min(90).max(3650).optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  rebalanceDays: z
    .union([z.literal(5), z.literal(21), z.literal(63), z.literal(252)])
    .optional(),
  slippage: z.number().min(0).max(0.02).optional(),
  holdBack: z.boolean().optional(),
};

const SETTINGS_HELP =
  "The test takes these settings and no others, each only when the person asked for it: `periodDays`, calendar days of prices, 90 to 3650 (left out, 3 years); `endDate`, the last day tested as YYYY-MM-DD (left out, the latest price); `rebalanceDays`, trading days between rebalances, 5, 21, 63 or 252 (left out, 21; not for rules that name the buying days); `slippage`, the allowance on top of the swap fee as a fraction, up to 0.02 (left out, 0.001); `holdBack`, true to keep the latest 30% of the period unseen while choosing (left out, false). The result's `evidence` says holds up, weak or can't tell, with its checks: give it with what failed, and never as a chance of profit. Say you can't change anything else about the test.";

// Getting a strategy researched: locking its rules, doing the work in its Sandworm notebook, and handing the result back
export function addResearchTools(server: McpServer, api: Api) {
  addTool(
    server,
    "get_test_plan",
    "What a strategy's backtest would run with and the reason for each setting, worked out from its own rules and prices. `mode` says which tool runs it: 'first' is confirm_rules, 'again' is rerun_backtest, and missing means neither can run now. Read it when the person asks what will be tested or why, or wants help choosing. Give the reasons as they are written; suggest no loss limit they didn't ask for.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/test-plan`)
  );

  addTool(
    server,
    "confirm_rules",
    `Lock a strategy's rules and start its research, which backtests it. Call it only when the person has asked for a backtest or full research by name; otherwise use buy_without_research. ${SETTINGS_HELP} If \`coverage.basis\` is 'fallback' or 'partly', make sure the person has been told what isn't on Base and has said to go ahead with what is tested. After this the strategy waits for research: do it on Sandworm, then give the result back with submit_research.`,
    { strategyId, ...testSettings },
    ({ strategyId: id, ...settings }) =>
      api.post(`/strategies/${path(id)}/confirm`, settings)
  );

  addTool(
    server,
    "rerun_backtest",
    `Run a finished backtest again with other settings, on the same rules. Earlier backtests are kept (list_backtests). Only when the person asks for it. What you leave out is the standard, not what the run before had, so pass every setting they want. ${SETTINGS_HELP} To change the loss limit or the most in one stock, change the rule (add_rule, remove_rule), which starts a new version, then confirm_rules.`,
    { strategyId, ...testSettings },
    ({ strategyId: id, ...settings }) =>
      api.post(`/strategies/${path(id)}/rerun`, settings)
  );

  addTool(
    server,
    "keep_earlier_backtest",
    "When a backtest run again stopped with an error, set it aside and go back to the result before it.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/keep-earlier`)
  );

  addTool(
    server,
    "buy_without_research",
    "Make a strategy ready to buy with no research and no backtest: its stocks in equal parts. This is the normal way for someone who just wants to buy and hold. `amount` is the USDC to put in, only as the person said it. Nothing is bought yet: follow it with propose_trade, which puts the buy in their chat to confirm with one press and sign in their wallet.",
    { strategyId, amount: z.number().positive().optional() },
    ({ strategyId: id, amount }) =>
      api.post(`/strategies/${path(id)}/skip-research`, { amount })
  );

  addTool(
    server,
    "check_research",
    "Where a strategy's research has got to: its stage, any progress, and the error if it stopped.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/ready`)
  );

  addTool(
    server,
    "retry_research",
    "Start research again for a strategy whose research stopped with an error.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/retry`)
  );

  addTool(
    server,
    "list_research_requests",
    "Strategies whose rules the person has confirmed and that are waiting for research. Each is something to test on Sandworm: build it in the strategy's backtest notebook (open_strategy_notebook), then call submit_research. Each has `coverage`: research the stocks in `tests`, and say plainly in the result that what is in `couldntMatch` was not tested.",
    {},
    () => api.get("/strategies/waiting")
  );

  addTool(
    server,
    "submit_research",
    [
      "Hand back the research for a strategy that is waiting for it. Only works once per strategy, and only while it is waiting.",
      "First read get_market for the strategy: the stocks the idea is about, found from real data, and what can and cannot be bought on Base. Build the work as ONE Sandworm notebook next: get it with open_strategy_notebook (kind backtest), then use the Sandworm tools add_cell and run_notebook on it, laid out as get_strategy's `report.outline` says: a 'Start here' cell, then each numbered part with a heading cell titled exactly as given. Never make a second notebook; add to the first. Then pass what it shows here.",
      "Pass `name` too: a short, specific name for the strategy that fits the person's idea (under 60 characters, plain words, no quotes). It replaces the made-up one unless the person chose their own.",
      "Pass `blocks` too: the id of each part's heading cell, by the part's id (answer, numbers, growth, checks, drawdown, risk, buyable, stocks, sources), so each part of the report links to its own place in the notebook. Every step's url must be the notebook's own.",
      "Keep it small: a one-line headline, a short summary, up to 8 metrics, a couple of charts and up to 8 notes. The full analysis stays in the notebook, and it must be linked with its Sandworm url.",
      "Set isExample to true when the numbers are made up or from dummy data, so the person is told.",
      "The headline and summary must only claim what was tested: if the strategy's `coverage.couldntMatch` is not empty, say in the summary that those weren't tested because they aren't on Base yet.",
    ].join(" "),
    { strategyId, result: researchResultSchema },
    ({ strategyId: id, result }) =>
      api.post(`/strategies/${path(id)}/research`, { result })
  );

  addTool(
    server,
    "log_research",
    "Tell the person what you are doing while you research a strategy that is waiting for it, so they can follow your work from its chat in Sandworm Stocks, as they can in the Sandworm notebook. Call it as you go: after you write or run a cell (state making, made or ran, the cell's title and kind), and with a line on what you found or are about to do. Keep each line short. Don't log setup cells or your thinking: the person is shown findings. Only while the strategy is waiting for research.",
    {
      strategyId,
      notebookUrl: z.string().url().optional(),
      status: z.enum(["running", "failed"]).optional(),
      parts: z
        .array(
          z.discriminatedUnion("type", [
            z.object({
              type: z.literal("thinking"),
              text: z.string().min(1).max(1200),
            }),
            z.object({
              type: z.literal("action"),
              state: z.enum(["making", "made", "ran"]),
              title: z.string().min(1).max(120),
              blockType: z.string().max(30).optional(),
            }),
            z.object({
              type: z.literal("text"),
              text: z.string().min(1).max(3000),
            }),
            z.object({
              type: z.literal("error"),
              message: z.string().min(1).max(300),
            }),
          ])
        )
        .max(20),
    },
    ({ strategyId: id, ...told }) =>
      api.post(`/strategies/${path(id)}/research/log`, told)
  );

  addTool(
    server,
    "save_reply",
    "Put the conversation into the strategy's chat in the app: what the person asked you (their words, as they wrote them) and your closing reply to it. Call it once, last, for every message they send, when you have finished the work, so they can read it there as well as here. Leave out strategyId when you have been working on one strategy: it goes to that one. It changes nothing about the strategy.",
    {
      strategyId: strategyId.optional(),
      request: z.string().min(1).max(4000).optional(),
      message: z.string().min(1).max(20000),
    },
    async ({ strategyId: named, ...said }) => {
      const id = named ?? getCurrentStrategyId(server);
      if (!id)
        throw new ApiError(
          "Say which strategy this is the reply for: there is none that the person has been talking about"
        );
      rememberStrategy(server, id);
      return api.post(`/strategies/${path(id)}/agent/reply`, {
        ...said,
        session: endSession(server, id),
      });
    }
  );

  addTool(
    server,
    "open_strategy_notebook",
    "The Sandworm notebook to work in for a strategy. Each strategy has a folder in Sandworm. Each version of the strategy has its own research (technical analysis and company news, one for all its stocks), backtest and report notebooks; this gives the current version's. Sources is one notebook for every version, holding every page any version's research cited, and it only grows. This gives the one you ask for, making it the first time. Call it instead of create_notebook, then pass its notebookId and workspaceId to the Sandworm tools.",
    {
      strategyId,
      kind: z.enum(["research", "backtest", "report", "sources"]),
    },
    ({ strategyId: id, kind }) =>
      api.post(`/strategies/${path(id)}/agent/notebooks`, { kind })
  );

  addTool(
    server,
    "add_to_research",
    "Keep something from the conversation in the strategy's research notebook: markdown, with a link for every source it names. For an answer the person asks you to keep, or a finding they would want when deciding, from a page or data you read. Not for questions, changed settings or errors. It makes the notebook if there is none, says so in the strategy's chat, and does not add the same words twice.",
    { strategyId, note: z.string().min(1).max(20000) },
    ({ strategyId: id, note }) =>
      api.post(`/strategies/${path(id)}/agent/research-notes`, { note })
  );
}
