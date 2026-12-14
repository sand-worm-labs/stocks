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

// A strategy's rules and what it invests in, and the questions the app is still asking about them
export function addRuleTools(server: McpServer, api: Api) {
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
      RULE_SHAPES_HELP,
      TRADE_RULES_HELP,
      "A strategy has one each of budget, max-weight, min-liquidity, approval, portfolio-stop, schedule, max-per-buy, max-invested, buy-dip, trailing-stop, min-hold, sell-by, split and pick-top. If the strategy already has research, a backtest or a report, changing the rules starts a new version: the current one keeps all of it (list_versions), and the new one's rules have to be confirmed again with confirm_rules. Tell the person this before you do it. A strategy that has traded can't be changed: use revise_strategy.",
    ].join(" "),
    { strategyId, rules: z.array(ruleSetting).max(20) },
    ({ strategyId: id, rules }) =>
      api.put(`/strategies/${path(id)}/rules`, { rules })
  );

  addTool(
    server,
    "set_focus",
    [
      "Set what a strategy that hasn't traded yet is for and what it invests in: goal, horizon, include, avoid. Only from the person's own words, never your own choice. Pass only what they said. If it already has research, a backtest or a report, changing its stocks starts a new version: the current one keeps all of it (list_versions). Tell the person this before you do it.",
      "To put stocks in beside the ones it holds, use `add`, and to take some out, `remove`. `include` REPLACES every stock it holds, so use it only when they say what the whole list should be. Each takes companies, tickers or themes (big tech, food). The answer's `stocks` is every stock it now holds: name exactly those. It also says what was added, removed and not added with why: tell the person all of it, and when `isResearchDiscarded` is true, that the rules have to be confirmed again. When `newVersion` is set, the change started that version: the version before keeps its research, backtest and report (list_versions), so say nothing was lost. The loss limit is a rule (portfolio-stop), set with add_rule or edit_rules.",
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
      RULE_SHAPES_HELP,
      TRADE_RULES_HELP,
      "A strategy has one each of budget, max-weight, min-liquidity, approval, portfolio-stop, schedule, max-per-buy, max-invested, buy-dip, trailing-stop, min-hold, sell-by, split and pick-top: adding one it already has changes it. A second stop-loss or take-profit is added beside the first, so to change one of those, remove_rule it first. The answer's `changes` says what changed: say that, and when `isResearchDiscarded` is true, that the rules have to be confirmed again. When `newVersion` is set, the change started that version: the version before keeps its research, backtest and report (list_versions), so say nothing was lost. If the strategy already has research, a backtest or a report, the change starts a new version: the current one keeps all of it, and the new one has to be confirmed and backtested again. Tell the person this before you do it. A strategy that has traded can't be changed: use revise_strategy.",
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
      "The answer's `changes` says what was removed: say that, and when `isResearchDiscarded` is true, that the rules have to be confirmed again. When `newVersion` is set, the change started that version: the version before keeps its research, backtest and report (list_versions), so say nothing was lost.",
    ].join(" "),
    { strategyId, rule: ruleSetting },
    ({ strategyId: id, rule }) =>
      api.post(`/strategies/${path(id)}/rules/remove`, { rule })
  );
}
