import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { addTool, path } from "../tool";
import type { Api } from "../api";
import {
  ruleSetting,
  RULE_SHAPES_HELP,
  TRADE_RULES_HELP,
} from "./rule-setting";

const strategyId = z.string();

// What a person does with their strategies in the app, from making one to sharing its report. Each tool is one of the app's own API calls (the
// same ones its pages make), so what is allowed and what is refused is the same in both.
export function addStrategyTools(server: McpServer, api: Api) {
  addTool(
    server,
    "list_strategies",
    "Every strategy this person has made, newest first, with where each one is: its status (draft, live, closed) and stage. What they have deleted is not here: see list_trash.",
    {},
    () => api.get("/strategies")
  );

  addTool(
    server,
    "get_attention",
    "Start here when a session begins: which of this person's open strategies need something (rules to confirm, research waiting for an agent or failed, ready to start, a stock over its cap), each with a line saying what and, where there is one, the tool that does it. `total` is how many open strategies they have; one that isn't listed needs nothing.",
    {},
    () => api.get("/strategies/attention")
  );

  addTool(
    server,
    "get_status",
    "One strategy in a few lines: its status and stage, what to do next (`attention`), and for one that is trading what it is worth, its cash and each stock's share and change (fractions: 0.35 is 35%). Much smaller than get_report: use this to answer 'how is it doing?' and read get_report only when you need the research or the full history.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/status`)
  );

  addTool(
    server,
    "create_strategy",
    [
      "Make a strategy from an idea in plain words, such as 'big tech, no more than 25% in one stock'. It comes back with its id and `coverage`: how much of what the idea named can be bought on Base.",
      "Read `coverage` before anything else. basis 'fallback' means NOTHING the idea named is on Base, so the strategy would test the most liquid stocks instead; 'partly' means some of it isn't. Tell the person what couldn't be matched (`couldntMatch`) and what would be tested (`tests`), and let them choose: go ahead, or make a new strategy with a different idea. Never force the missing names into the rules.",
      "Read the idea yourself and pass the rules you take from it as `rules`: what the person said, as settings (a budget, a most in any one stock, how much loss they can live with as a portfolio-stop, and so on), never more than they said and never a number they didn't give. The app then starts from your rules, shows the person they are yours, and they read them and change what they want. Without `rules` the app reads the idea itself, which is less exact.",
      `${RULE_SHAPES_HELP} A strategy has one each of budget, max-weight, min-liquidity, approval, portfolio-stop, schedule, max-per-buy, max-invested, buy-dip, trailing-stop, min-hold, sell-by, split and pick-top.`,
      TRADE_RULES_HELP,
      "A brief that only says to buy named stocks, such as 'buy $100 of Nvidia and Apple', needs no rules: pass it without `rules`, and with an amount in it the strategy comes back ready to buy. Otherwise read the rules with get_strategy, and once the person has seen them use buy_without_research, or confirm_rules only if they asked for a backtest.",
    ].join(" "),
    {
      brief: z.string().min(1).max(2000),
      rules: z.array(ruleSetting).max(20).optional(),
    },
    input => api.post("/strategies", input)
  );

  addTool(
    server,
    "get_strategy",
    "One strategy: the person's idea, the rules it was turned into, the stocks it would hold, and how its report should come out. `coverage` says how much of what the idea named is on Base, what couldn't be matched, and what is actually tested.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/brief`)
  );

  addTool(
    server,
    "get_market",
    [
      "What the market on Base holds for a strategy's idea: the stocks it is about, found by what each one is (its sector and industry, from the data) and not by a fixed list.",
      "It is not the whole market: a company or kind of company that isn't here may still be on Base, so look with list_stocks before saying it isn't.",
      "Each candidate has its symbol, company, sector, industry, contract address, price and `liquidity` (what its pool on Base holds; missing means it can't be bought yet), and why it matched. `topics` says, for each kind of company the idea names, how many are listed and how many can be bought; `notes` says what is missing; `sectors` says what the market is made of.",
      "Start your research on the idea here: look at these stocks and say which you used and why.",
    ].join(" "),
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/market`)
  );

  addTool(
    server,
    "get_report",
    "All of a strategy as its owner sees it: its stage, what the research found, what it holds, its cash, and what has happened to it.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}`)
  );

  addTool(
    server,
    "rename_strategy",
    "Give a strategy a new name. Allowed at any stage, even while it is trading; it changes only the name.",
    { strategyId, name: z.string().min(1).max(200) },
    ({ strategyId: id, name }) => api.patch(`/strategies/${path(id)}`, { name })
  );

  addTool(
    server,
    "revise_strategy",
    [
      "Make a new strategy from one that has results, with some of its stocks taken out or put in, or its rules changed; with nothing changed it is the same strategy tested again on today's prices. The one it was made from is not touched, so its results stay as they were.",
      "It is refused for a strategy with no research results yet: change that one directly with set_focus or edit_rules. Use this, never a sale, to drop a stock that lost: the new strategy is a draft that the person reads and confirms like any other (confirm_rules), then it is researched. Names are the stocks' symbols (see get_market); a stock that can't be bought, or whose pool is thinner than the strategy's own rule, is refused with the reason.",
      "The new strategy says it was changed after seeing results. Tell the person that: a better number afterwards is partly hindsight.",
      "To trade it, compare_revision, then the person buys it in the app, where their wallet signs.",
    ].join(" "),
    {
      strategyId,
      remove: z.array(z.string().max(32)).max(20).optional(),
      add: z.array(z.string().max(32)).max(20).optional(),
      rules: z.array(ruleSetting).max(20).optional(),
    },
    ({ strategyId: id, ...change }) =>
      api.post(`/strategies/${path(id)}/revise`, change)
  );

  addTool(
    server,
    "compare_revision",
    "A revision beside the strategy it was made from: each number the research found, before and after, the stocks that came and went, and a caution when the change was made after seeing results. `ready: false` says why it can't be compared yet.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/compare`)
  );

  addTool(
    server,
    "list_versions",
    [
      "Every version of a strategy, newest first. A strategy moves on to a new version when its rules or stocks change after it has research, a backtest or a report, and every earlier version is kept whole: its rules, stocks, backtest, report and research notebook.",
      "Each card says what changed from the version before, what its backtest found and the links to its notebooks. `sources` is the one Sources notebook all versions share.",
    ].join(" "),
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/versions`)
  );

  addTool(
    server,
    "list_backtests",
    [
      "Every backtest a strategy has run, newest first, numbered in the order they ran. Each is its own version: running the backtest again adds one and never writes over the one before, and each has its own notebook, report and findings.",
      "`version` is the version of the rules it tested; `isShown` marks the one the app shows by default. Research is not listed here: a strategy has one research notebook, shared by every backtest.",
    ].join(" "),
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/backtests`)
  );

  addTool(
    server,
    "read_backtest",
    "One backtest whole, by the `id` list_backtests gave: its result, its report and the orders it planned, as they were when it ran. Use it to read or compare an earlier backtest.",
    { strategyId, backtestId: z.string().uuid() },
    ({ strategyId: id, backtestId }) =>
      api.get(`/strategies/${path(id)}/backtests/${path(backtestId)}`)
  );

  addTool(
    server,
    "list_reports",
    "Every report a strategy has, newest first: one for each backtest that finished, numbered as its backtest is, with the rules and stocks it was run on and the version of the rules. None is written over when the backtest is run again.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/reports`)
  );

  addTool(
    server,
    "read_report",
    "One report whole, by the `id` list_reports gave: what its backtest found, the rules and stocks it was run on, and the orders it planned. Use it to read or compare an earlier report.",
    { strategyId, reportId: z.string().uuid() },
    ({ strategyId: id, reportId }) =>
      api.get(`/strategies/${path(id)}/reports/${path(reportId)}`)
  );

  addTool(
    server,
    "use_version",
    "Go back (or forward) to a kept version of a strategy that isn't trading: its rules, stocks and results become the current ones again. Nothing of any version is deleted. Refused for a strategy that trades, while work on it is running, and for a version whose backtest never finished. Only when the person asks for that version.",
    { strategyId, version: z.number().int().min(1) },
    ({ strategyId: id, version }) =>
      api.post(`/strategies/${path(id)}/versions/use`, { version })
  );

  addTool(
    server,
    "share_report",
    "A link anyone can open to read a strategy's report, without signing in. Only for a strategy that has a report.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/share`)
  );

  addTool(
    server,
    "get_activity",
    "What has happened to this person's strategies: research started and finished, trading started, money put in, stocks bought and sold. Newest first. Pass strategyId for one strategy.",
    { strategyId: strategyId.optional() },
    ({ strategyId: only }) =>
      api.get(only ? `/strategies/${path(only)}/activity` : "/activity")
  );
}
