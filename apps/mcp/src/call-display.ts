import { RULE_TYPE } from "./rules.constants";

// How a tool call reads in the strategy's chat in the app: one plain sentence, made from what was asked and what came back, the way the
// Sandworm app's own chat words each step an agent takes. Calls that change nothing get a line too, so the chat shows every step.
type Args = Record<string, unknown>;
type Result = Record<string, unknown>;

const MAX_ERROR = 300;

const str = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (typeof value === "number" ? value : undefined);
const list = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
const usd = (amount?: number) =>
  amount === undefined ? "" : `$${amount.toLocaleString("en-US")}`;
const percent = (share?: number) =>
  share === undefined ? "" : `${Math.round(share * 100)}%`;
const firstLine = (text: string) =>
  text
    .split("\n")
    .find(line => line.trim())
    ?.trim() ?? "";
const quoted = (text: string, longest = 60) =>
  `"${text.length > longest ? `${text.slice(0, longest).trimEnd()}…` : text}"`;
const words = (tool: string) => tool.replaceAll("_", " ");

function parseResult(text: string): Result {
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
      ? (parsed as Result)
      : {};
  } catch {
    return {};
  }
}

// A rule as the person reads it on the rules page
function ruleText(rule: Args): string {
  switch (rule.type) {
    case RULE_TYPE.budget:
      return `budget ${usd(num(rule.amount))}`;
    case RULE_TYPE.maxWeight:
      return `no more than ${percent(num(rule.limit))} in one stock`;
    case RULE_TYPE.minLiquidity:
      return `pools of at least ${usd(num(rule.amount))}`;
    case RULE_TYPE.stopLoss:
      return `sell a stock that falls ${percent(num(rule.limit))}`;
    case RULE_TYPE.takeProfit:
      return `sell a stock that gains ${percent(num(rule.limit))}`;
    case RULE_TYPE.portfolioStop:
      return `pause the whole strategy if it falls ${percent(num(rule.limit))}`;
    case RULE_TYPE.approval:
      return "ask before trading";
    case RULE_TYPE.maxPerBuy:
      return `no more than ${usd(num(rule.amount))} a buy`;
    case RULE_TYPE.maxInvested:
      return `no more than ${usd(num(rule.amount))} invested`;
    case RULE_TYPE.limitBuy:
      return `buy ${str(rule.symbol)} at ${usd(num(rule.price))} or less`;
    case RULE_TYPE.buyDip:
      return `buy only ${percent(num(rule.fall))} below the high`;
    case RULE_TYPE.trailingStop:
      return `flag a sale ${percent(num(rule.limit))} below the high`;
    case RULE_TYPE.limitSell:
      return `flag a sale of ${str(rule.symbol)} at ${usd(num(rule.price))}`;
    case RULE_TYPE.minHold:
      return `hold at least ${num(rule.days)} days`;
    case RULE_TYPE.sellBy:
      return `sell by ${str(rule.date)}`;
    case RULE_TYPE.sellOnFall:
      return `flag a sale of ${percent(num(rule.share) || 1)} after a ${percent(num(rule.fall))} fall in ${num(rule.days)} trading days`;
    case RULE_TYPE.schedule:
      return `buy only on set days (every ${str(rule.every)})`;
    default:
      return str(rule.type).replaceAll("-", " ") || "a rule";
  }
}

// Only what the app says changed, not the whole list: the person sees the rules themselves in the app
const changesText = (result: Result) => {
  const changes = list(result.changes);
  return changes.length
    ? `Changed the rules: ${changes.join("; ")}`
    : "Saved the rules, with nothing changed";
};

// What was set, then everything that happened to the stocks, so a stock dropped or refused is never something the person finds out later
function focusText(args: Args, result: Result) {
  const stocks = list(result.stocks);
  const removed = list(result.removed);
  const notAdded = list(result.notAdded);
  const isAboutStocks = [args.include, args.avoid, args.add, args.remove].some(
    value => list(value).length
  );
  const set = [
    str(args.goal) ? `goal ${str(args.goal)}` : "",
    str(args.horizon) ? `horizon ${str(args.horizon)}` : "",
    isAboutStocks ? `stocks ${stocks.join(", ")}` : "",
  ].filter(Boolean);
  const said = [
    `Set ${set.join("; ") || "nothing new"}`,
    removed.length ? `Took out ${removed.join(", ")}` : "",
    notAdded.length ? `Not added. ${notAdded.join("; ")}` : "",
    result.isResearchDiscarded
      ? "The research was discarded: confirm the rules again"
      : "",
  ];
  return said.filter(Boolean).join(". ");
}

const SAYS: Record<string, (args: Args, result: Result) => string> = {
  create_notebook: () => "Started a research notebook",
  add_cell: args =>
    str(args.title) ? `Added ${quoted(str(args.title))}` : "Added a cell",
  update_cell: () => "Changed a cell",
  delete_cell: () => "Removed a cell",
  run_notebook: () => "Ran the notebook",
  set_dashboard: () => "Picked the highlights",
  get_attention: () => "Checked what needs attention",
  list_strategies: () => "Listed the strategies",
  list_trash: () => "Looked in the trash",
  get_status: () => "Checked how it is doing",
  get_strategy: () => "Read the strategy and its rules",
  get_rules: () => "Read the rules",
  get_questions: () => "Read what is still to be chosen",
  answer_questions: () => "Answered the questions",
  get_report: () => "Read the whole report",
  get_activity: () => "Read the activity",
  get_market: () => "Looked at the stocks the idea can use",
  list_research_requests: () => "Looked for research that is waiting",
  check_research: () => "Checked how the research is going",
  compare_revision: () => "Compared the new version with the first",
  preview_rebalance: () => "Previewed a rebalance",
  preview_switch: () => "Previewed switching to the new version",
  list_stocks: args =>
    str(args.theme)
      ? `Listed the stocks for ${str(args.theme)}`
      : "Listed the stocks",
  get_stock: args => `Looked at ${str(args.symbol) || "a stock"}`,
  get_market_summary: () => "Looked at what the market holds",
  create_strategy: (args, result) =>
    `Made a strategy${str(result.name) ? ` called ${quoted(str(result.name))}` : ""} from the idea ${quoted(str(args.brief))}`,
  rename_strategy: args => `Renamed it to ${quoted(str(args.name))}`,
  add_rule: (args, result) =>
    list(result.changes).length
      ? changesText(result)
      : `Added a rule: ${ruleText((args.rule ?? {}) as Args)}`,
  remove_rule: (_, result) => changesText(result),
  edit_rules: (_, result) => changesText(result),
  set_focus: (args, result) => focusText(args, result),
  confirm_rules: () => "Locked the rules and started the backtest",
  buy_without_research: () => "Made it ready to buy, with no research",
  retry_research: () => "Started the research again",
  open_strategy_notebook: input => `Opened the ${str(input.kind)} notebook`,
  add_to_research: () => "Added to the research notebook",
  submit_research: (_, result) =>
    `Handed back the research${str(result.stage) ? ` (now ${str(result.stage)})` : ""}`,
  share_report: (_, result) =>
    `Made a link to the report${str(result.url) ? `: ${str(result.url)}` : ""}`,
  revise_strategy: args => {
    const removed = list(args.remove);
    const added = list(args.add);
    const changes = [
      removed.length ? `without ${removed.join(", ")}` : "",
      added.length ? `with ${added.join(", ")}` : "",
      args.rules ? "with new rules" : "",
    ].filter(Boolean);
    return `Made a new version${changes.length ? ` ${changes.join(" and ")}` : ""}, and left the first as it was`;
  },
  restore_strategy: () => "Restored it from the trash",
  change_funds: args =>
    `${args.direction === "add" ? "Added" : "Took out"} ${usd(num(args.amount))}`,
  sell: args => {
    const symbols = list(args.symbols);
    return `Sold ${symbols.length ? symbols.join(", ") : "stocks"}${num(args.share) ? ` (${percent(num(args.share))})` : ""}`;
  },
  rebalance: () => "Rebalanced it, as the preview showed",
  switch_to_revision: () =>
    "Switched to the new version, as the preview showed",
  close_strategy: () => "Closed it: everything sold and the cash taken out",
  delete_strategy: () => "Moved it to the trash",
  purge_strategy: () => "Deleted it for good",
};

/// What to say of a call: a refusal says so, in the app's own words, and anything else is the sentence for that tool
export function describeCall(
  tool: string,
  args: Args,
  resultText: string,
  isError: boolean
): string {
  if (isError)
    return `${words(tool)} failed: ${firstLine(resultText).slice(0, MAX_ERROR)}`;
  return SAYS[tool]?.(args, parseResult(resultText)) ?? `Called ${words(tool)}`;
}
