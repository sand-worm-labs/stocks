import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { currentStrategy, endSession, rememberStrategy } from "../mirror";
import { researchResultSchema } from "../research-result";
import { addTool, path } from "../tool";
import { ApiError, type Api } from "../api";
import { CONDITION_MODE, RULE_TYPE } from "../rules.constants";

const strategyId = z.string();

// Without this an agent has to guess how a condition is written, is refused, and asks the person about it
const CONDITION_HELP = [
  "Only for condition, buy-when and sell-when.",
  'One comparison is {"left": {"symbol", "indicator"}, "op": ">" or "<", "right": {"symbol", "indicator"} or {"value"}}.',
  'Join several with {"all": [conditions]} (each must be true) or {"any": [conditions]} (one is enough).',
  'An indicator is {"kind": "price"}, or {"kind", "days"} with kind sma, ema, sma-return, rsi, return, volatility, drawdown or std-price.',
  "days are trading days: 5 a week, 21 a month. return, drawdown, sma-return and volatility are fractions (-0.15 is down 15%), rsi is 0 to 100, the rest are USDC.",
  "Write each symbol exactly as the strategy's stocks write it.",
  'Example, below its 200-day average: {"left": {"symbol": "AAPLc", "indicator": {"kind": "price"}}, "op": "<", "right": {"symbol": "AAPLc", "indicator": {"kind": "sma", "days": 200}}}.',
  "Work this out from the person's words yourself: never ask them how to write it.",
].join(" ");

// A rule as `get_rules` gives its setting. The app checks each one in full and says what is wrong with it, so this only says what to send.
const ruleSetting = z.object({
  type: z.enum([
    RULE_TYPE.budget,
    RULE_TYPE.maxWeight,
    RULE_TYPE.minLiquidity,
    RULE_TYPE.approval,
    RULE_TYPE.stopLoss,
    RULE_TYPE.takeProfit,
    RULE_TYPE.portfolioStop,
    RULE_TYPE.condition,
    RULE_TYPE.schedule,
    RULE_TYPE.maxPerBuy,
    RULE_TYPE.maxInvested,
    RULE_TYPE.limitBuy,
    RULE_TYPE.buyDip,
    RULE_TYPE.buyWhen,
    RULE_TYPE.trailingStop,
    RULE_TYPE.limitSell,
    RULE_TYPE.minHold,
    RULE_TYPE.sellBy,
    RULE_TYPE.sellWhen,
    RULE_TYPE.sellOnFall,
  ]),
  amount: z.number().optional(),
  limit: z.number().optional(),
  pause: z.number().optional(),
  mode: z.enum([CONDITION_MODE.never, CONDITION_MODE.only]).optional(),
  condition: z.record(z.unknown()).optional().describe(CONDITION_HELP),
  every: z.enum(["day", "week", "month", "quarter", "year"]).optional(),
  interval: z.number().optional(),
  weekdays: z.array(z.number()).optional(),
  day: z.number().optional(),
  month: z.number().optional(),
  from: z.string().optional(),
  symbol: z.string().optional(),
  price: z.number().optional(),
  fall: z.number().optional(),
  days: z.number().optional(),
  share: z.number().optional(),
  date: z.string().optional(),
});

const TRADE_RULES_HELP =
  "Rules for one side of a trade: max-per-buy {amount}, max-invested {amount}, limit-buy {symbol, price}, buy-dip {fall: 0 to 1, days}, buy-when {condition}, trailing-stop {limit}, limit-sell {symbol, price}, min-hold {days}, sell-by {date: YYYY-MM-DD}, sell-when {condition}, sell-on-fall {fall: 0 to 1, days, share?: 0 to 1}. sell-on-fall is the rule for 'sell if it falls 15% in a month', in preference to a condition: a stock's price against what it was `days` trading days ago (5 a week, 21 a month), and `share` is how much of it to sell, left out for all of it. A strategy can have several. A price is of one token in USDC. The buy rules refuse a buy. So do budget (and max-invested) once that much is in, min-liquidity for a thinner pool, and condition while it says not to; none of them refuses a sale. The sell rules, like stop-loss, take-profit and portfolio-stop, never sell by themselves: they say when to, and the person signs the sale. Tell the person that when you set one.";

// What a person does with their strategies in the app, from making one to getting its research back and sharing the report. Each tool is one
// of the app's own API calls (the same ones its pages make), so what is allowed and what is refused is the same in both.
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
      "A rule is {type, ...}: budget {amount}, max-weight {limit: 0 to 1}, min-liquidity {amount}, approval, stop-loss {limit}, take-profit {limit}, portfolio-stop {limit, pause?},  condition {mode: never|only, condition}, schedule {every: day|week|month|quarter|year, weekdays? (1 Monday to 7 Sunday, for week), day? (of the month, for month, quarter, year; 31 is the last), month? (for year), interval?, from? (YYYY-MM-DD, needed when interval is over 1)}: the days it may buy, New York time; buying is refused on other days, selling never is. A strategy has one each of budget, max-weight, min-liquidity, approval, portfolio-stop, schedule, max-per-buy, max-invested, buy-dip, trailing-stop, min-hold and sell-by.",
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
    "get_rules",
    "A strategy's rules as the person sees them: each in plain words with the exact setting behind it, whether they are confirmed yet, and, once it is trading, how close each is to its limit. `coverage` says what of the person's idea isn't on Base and what is tested instead.",
    { strategyId },
    input => api.get(`/strategies/${path(input.strategyId)}/rules`)
  );

  addTool(
    server,
    "edit_rules",
    [
      "Replace all the rules of a strategy that hasn't traded yet: a rule left out is deleted. To change or remove one rule, use add_rule or remove_rule instead. Pass the whole list: start from get_rules, whose `setting` of each rule is what to send back, changed as needed.",
      "A rule is {type, ...}: budget {amount}, max-weight {limit: 0 to 1}, min-liquidity {amount}, approval, stop-loss {limit}, take-profit {limit}, portfolio-stop {limit, pause?},  condition {mode: never|only, condition}, schedule {every: day|week|month|quarter|year, weekdays? (1 Monday to 7 Sunday, for week), day? (of the month, for month, quarter, year; 31 is the last), month? (for year), interval?, from? (YYYY-MM-DD, needed when interval is over 1)}: the days it may buy, New York time; buying is refused on other days, selling never is.",
      TRADE_RULES_HELP,
      "A strategy has one each of budget, max-weight, min-liquidity, approval, portfolio-stop, schedule, max-per-buy, max-invested, buy-dip, trailing-stop, min-hold and sell-by. If the rules were already confirmed, changing them discards the research and its results, and the rules have to be confirmed again with confirm_rules: tell the person this before you do it. A strategy that has traded can't be changed: use revise_strategy.",
    ].join(" "),
    { strategyId, rules: z.array(ruleSetting).max(20) },
    ({ strategyId: id, rules }) =>
      api.put(`/strategies/${path(id)}/rules`, { rules })
  );

  addTool(
    server,
    "set_focus",
    [
      "Set what a strategy that hasn't traded yet is for and what it invests in: goal, horizon, include, avoid. Only from the person's own words, never your own choice. Pass only what they said. If its rules were confirmed, changing its stocks discards the research: tell the person this before you do it.",
      "To put stocks in beside the ones it holds, use `add`, and to take some out, `remove`. `include` REPLACES every stock it holds, so use it only when they say what the whole list should be. Each takes companies, tickers or themes (big tech, food). The answer's `stocks` is every stock it now holds: name exactly those. It also says what was added, removed and not added with why: tell the person all of it, and when `isResearchDiscarded` is true, that the rules have to be confirmed again. The loss limit is a rule (portfolio-stop), set with add_rule or edit_rules.",
    ].join(" "),
    {
      strategyId,
      goal: z.string().max(120).optional(),
      horizon: z.string().max(60).optional(),
      include: z.array(z.string().max(40)).max(12).optional(),
      avoid: z.array(z.string().max(40)).max(12).optional(),
      add: z.array(z.string().max(40)).max(12).optional(),
      remove: z.array(z.string().max(40)).max(12).optional(),
    },
    ({ strategyId: id, ...focus }) =>
      api.put(`/strategies/${path(id)}/focus`, focus)
  );

  addTool(
    server,
    "get_questions",
    "What the app is still asking the person about a strategy, with the answers it offers. Ask them these, and don't answer for them.",
    { strategyId },
    ({ strategyId: id }) => api.get(`/strategies/${path(id)}/agent/questions`)
  );

  addTool(
    server,
    "answer_questions",
    [
      "Answer the questions get_questions gave, only with what the person chose. Each answer is {questionId, value}: a number of USDC for money, a fraction for percent (0.2 is 20%), a string for a choice, a list of symbols for stocks.",
      "Pass the messageId get_questions gave. An empty list closes the questions with nothing set. A bad value saves nothing and says which.",
    ].join(" "),
    {
      strategyId,
      messageId: z.string(),
      answers: z
        .array(
          z.object({
            questionId: z.string(),
            value: z.union([z.string(), z.number(), z.array(z.string())]),
          })
        )
        .max(10),
    },
    ({ strategyId: id, messageId, answers }) =>
      api.post(`/strategies/${path(id)}/agent/questions/${path(messageId)}`, {
        answers,
      })
  );

  addTool(
    server,
    "add_rule",
    [
      "Set one rule of a strategy that hasn't traded yet, the others left as they are: it is added, or it takes the place of the one of its kind. Use it to change a rule too: call it once for each rule, one call after another and not at once, with only that rule's own fields.",
      "A rule is {type, ...}: budget {amount}, max-weight {limit: 0 to 1}, min-liquidity {amount}, approval, stop-loss {limit}, take-profit {limit}, portfolio-stop {limit, pause?},  condition {mode: never|only, condition}, schedule {every: day|week|month|quarter|year, weekdays? (1 Monday to 7 Sunday, for week), day? (of the month, for month, quarter, year; 31 is the last), month? (for year), interval?, from? (YYYY-MM-DD, needed when interval is over 1)}: the days it may buy, New York time; buying is refused on other days, selling never is.",
      TRADE_RULES_HELP,
      "A strategy has one each of budget, max-weight, min-liquidity, approval, portfolio-stop, schedule, max-per-buy, max-invested, buy-dip, trailing-stop, min-hold and sell-by: adding one it already has changes it. A second stop-loss or take-profit is added beside the first, so to change one of those, remove_rule it first. The answer's `changes` says what changed: say that, and when `isResearchDiscarded` is true, that the rules have to be confirmed again. If the rules were already confirmed, this discards the research and its results, and they have to be confirmed again: tell the person this before you do it. A strategy that has traded can't be changed: use revise_strategy.",
    ].join(" "),
    { strategyId, rule: ruleSetting },
    ({ strategyId: id, rule }) =>
      api.post(`/strategies/${path(id)}/rules`, { rule })
  );

  addTool(
    server,
    "remove_rule",
    [
      "Take rules out of a strategy that hasn't traded yet, the others left as they are. Only the rules the person asked to be removed.",
      "People often call the portfolio-stop 'the stop loss': when they ask for the stop loss to go and there is no stop-loss rule, remove the portfolio-stop without asking. To remove every rule, call this once for each type it has.",
      "Always call get_rules first, and never work a rule out from the person's words or from an example: the wrong one would be removed. Pass `rule` as {type}, which removes every rule of that type. When it has several and they mean one, pick it from what get_rules answered and pass its `setting`. Days there are trading days: 1 week is 5, 3 weeks is 15, a month is 21.",
      "The answer's `changes` says what was removed: say that, and when `isResearchDiscarded` is true, that the rules have to be confirmed again.",
    ].join(" "),
    { strategyId, rule: ruleSetting },
    ({ strategyId: id, rule }) =>
      api.post(`/strategies/${path(id)}/rules/remove`, { rule })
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
    "confirm_rules",
    "Lock a strategy's rules and start its research, which backtests it. Call it only when the person has asked for a backtest or full research by name; otherwise use buy_without_research. If `coverage.basis` is 'fallback' or 'partly', make sure the person has been told what isn't on Base and has said to go ahead with what is tested. After this the strategy waits for research: do it on Sandworm, then give the result back with submit_research.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/confirm`)
  );

  addTool(
    server,
    "buy_without_research",
    "Make a strategy ready to buy with no research and no backtest: its stocks in equal parts. This is the normal way for someone who just wants to buy and hold. `amount` is the USDC to put in, only as the person said it. Nothing is bought: the person presses Buy in the app and signs with their wallet.",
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
      const id = named ?? currentStrategy(server);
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
    "The Sandworm notebook to work in for a strategy. Each strategy has a folder in Sandworm with three: research (technical analysis and company news, one for all its stocks), backtest and report. This gives the one you ask for, making it the first time. Call it instead of create_notebook, then pass its notebookId and workspaceId to the Sandworm tools.",
    { strategyId, kind: z.enum(["research", "backtest", "report"]) },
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

  addTool(
    server,
    "share_report",
    "A link anyone can open to read a strategy's report, without signing in. Only for a strategy that has a report.",
    { strategyId },
    input => api.post(`/strategies/${path(input.strategyId)}/share`)
  );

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

  addTool(
    server,
    "get_activity",
    "What has happened to this person's strategies: research started and finished, trading started, money put in, stocks bought and sold. Newest first. Pass strategyId for one strategy.",
    { strategyId: strategyId.optional() },
    ({ strategyId: only }) =>
      api.get(only ? `/strategies/${path(only)}/activity` : "/activity")
  );
}
