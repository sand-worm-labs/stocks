import { RULE_TYPE } from "./rules.constants";

// How a tool call reads in the strategy's chat in the app: one plain sentence, made from what was asked and what came back, the way the
// Sandworm app's own chat words each step an agent takes. Calls that change nothing get a line too, so the chat shows every step.
type Args = Record<string, unknown>;
type Result = Record<string, unknown>;

const MAX_ERROR = 300;

const readString = (value: unknown) => (typeof value === "string" ? value : "");
const readNumber = (value: unknown) =>
  typeof value === "number" ? value : undefined;
// A change after research starts a new version; the one before keeps everything it found
const describeNewVersion = (result: Args) => {
  if (typeof result.newVersion === "number")
    return `Started v${result.newVersion}: the earlier version keeps its research and results. Confirm the rules again`;
  return result.isResearchDiscarded ? "Confirm the rules again" : "";
};
const readStrings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
const formatUsd = (amount?: number) =>
  amount === undefined ? "" : `$${amount.toLocaleString("en-US")}`;
const formatPercent = (share?: number) =>
  share === undefined ? "" : `${Math.round(share * 100)}%`;
const getFirstLine = (text: string) =>
  text
    .split("\n")
    .find(line => line.trim())
    ?.trim() ?? "";
const quoteText = (text: string, longest = 60) => {
  const isTooLong = text.length > longest;
  const shown = isTooLong ? `${text.slice(0, longest).trimEnd()}…` : text;
  return `"${shown}"`;
};
const humanizeToolName = (tool: string) => tool.replaceAll("_", " ");

// What a sentence starts with, then the detail only when there is one
const appendIfSet = (sentence: string, detail: string, lead = " ") =>
  detail ? `${sentence}${lead}${detail}` : sentence;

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

const readUsd = (value: unknown) => formatUsd(readNumber(value));
const readPercent = (value: unknown) => formatPercent(readNumber(value));

function describeSellOnFall(rule: Args) {
  const share = formatPercent(readNumber(rule.share) || 1);
  const fall = readPercent(rule.fall);
  return `flag a sale of ${share} after a ${fall} fall in ${readNumber(rule.days)} trading days`;
}

const RULE_SENTENCES: Record<string, (rule: Args) => string> = {
  [RULE_TYPE.budget]: rule => `budget ${readUsd(rule.amount)}`,
  [RULE_TYPE.maxWeight]: rule =>
    `no more than ${readPercent(rule.limit)} in one stock`,
  [RULE_TYPE.minLiquidity]: rule => `pools of at least ${readUsd(rule.amount)}`,
  [RULE_TYPE.stopLoss]: rule =>
    `sell a stock that falls ${readPercent(rule.limit)}`,
  [RULE_TYPE.takeProfit]: rule =>
    `sell a stock that gains ${readPercent(rule.limit)}`,
  [RULE_TYPE.portfolioStop]: rule =>
    `pause the whole strategy if it falls ${readPercent(rule.limit)}`,
  [RULE_TYPE.approval]: () => "ask before trading",
  [RULE_TYPE.maxPerBuy]: rule => `no more than ${readUsd(rule.amount)} a buy`,
  [RULE_TYPE.maxInvested]: rule =>
    `no more than ${readUsd(rule.amount)} invested`,
  [RULE_TYPE.limitBuy]: rule =>
    `buy ${readString(rule.symbol)} at ${readUsd(rule.price)} or less`,
  [RULE_TYPE.buyDip]: rule =>
    `buy only ${readPercent(rule.fall)} below the high`,
  [RULE_TYPE.trailingStop]: rule =>
    `flag a sale ${readPercent(rule.limit)} below the high`,
  [RULE_TYPE.limitSell]: rule =>
    `flag a sale of ${readString(rule.symbol)} at ${readUsd(rule.price)}`,
  [RULE_TYPE.minHold]: rule => `hold at least ${readNumber(rule.days)} days`,
  [RULE_TYPE.sellBy]: rule => `sell by ${readString(rule.date)}`,
  [RULE_TYPE.sellOnFall]: describeSellOnFall,
  [RULE_TYPE.split]: () => "put less in what swings more",
  [RULE_TYPE.pickTop]: rule =>
    `hold the ${readNumber(rule.count)} best by ${readString(rule.by)}`,
  [RULE_TYPE.schedule]: rule =>
    `buy only on set days (every ${readString(rule.every)})`,
};

// A rule as the person reads it on the rules page
function describeRule(rule: Args): string {
  const type = readString(rule.type);
  const describeKnown = RULE_SENTENCES[type];
  if (describeKnown) return describeKnown(rule);
  return type.replaceAll("-", " ") || "a rule";
}

// Only what the app says changed, not the whole list: the person sees the rules themselves in the app
const describeChanges = (result: Result) => {
  const changes = readStrings(result.changes);
  return changes.length
    ? `Changed the rules: ${changes.join("; ")}`
    : "Saved the rules, with nothing changed";
};

// What was set, then everything that happened to the stocks, so a stock dropped or refused is never something the person finds out later
function describeFocus(args: Args, result: Result) {
  const stocks = readStrings(result.stocks);
  const removed = readStrings(result.removed);
  const notAdded = readStrings(result.notAdded);
  const isAboutStocks = [args.include, args.avoid, args.add, args.remove].some(
    value => readStrings(value).length
  );
  const goal = readString(args.goal);
  const horizon = readString(args.horizon);
  const set = [
    goal ? `goal ${goal}` : "",
    horizon ? `horizon ${horizon}` : "",
    isAboutStocks ? `stocks ${stocks.join(", ")}` : "",
  ].filter(Boolean);
  const sentences = [
    `Set ${set.join("; ") || "nothing new"}`,
    removed.length ? `Took out ${removed.join(", ")}` : "",
    notAdded.length ? `Not added. ${notAdded.join("; ")}` : "",
    describeNewVersion(result),
  ];
  return sentences.filter(Boolean).join(". ");
}

function describeCreation(args: Args, result: Result) {
  const name = readString(result.name);
  const made = appendIfSet(
    "Made a strategy",
    name ? quoteText(name) : "",
    " called "
  );
  return `${made} from the idea ${quoteText(readString(args.brief))}`;
}

function describeRevision(args: Args) {
  const removed = readStrings(args.remove);
  const added = readStrings(args.add);
  const changes = [
    removed.length ? `without ${removed.join(", ")}` : "",
    added.length ? `with ${added.join(", ")}` : "",
    args.rules ? "with new rules" : "",
  ].filter(Boolean);
  const made = appendIfSet("Made a new version", changes.join(" and "));
  return `${made}, and left the first as it was`;
}

function describeSale(args: Args) {
  const symbols = readStrings(args.symbols);
  const sold = `Sold ${symbols.join(", ") || "stocks"}`;
  const share = readNumber(args.share);
  return share ? `${sold} (${formatPercent(share)})` : sold;
}

function describeResearch(result: Result) {
  const stage = readString(result.stage);
  return stage
    ? `Handed back the research (now ${stage})`
    : "Handed back the research";
}

const SENTENCES: Record<string, (args: Args, result: Result) => string> = {
  create_notebook: () => "Started a research notebook",
  add_cell: args => {
    const title = readString(args.title);
    return title ? `Added ${quoteText(title)}` : "Added a cell";
  },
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
  get_test_plan: () => "Read what a backtest would run with",
  compare_revision: () => "Compared the new version with the first",
  list_versions: () => "Read every version of it",
  list_backtests: () => "Read every backtest it has run",
  read_backtest: () => "Read one of its backtests",
  list_reports: () => "Read every report it has",
  read_report: () => "Read one of its reports",
  use_version: args => `Went back to v${String(args.version ?? "")}`,
  preview_rebalance: () => "Previewed a rebalance",
  preview_switch: () => "Previewed switching to the new version",
  list_stocks: args => {
    const theme = readString(args.theme);
    return theme ? `Listed the stocks for ${theme}` : "Listed the stocks";
  },
  get_stock: args => `Looked at ${readString(args.symbol) || "a stock"}`,
  measure_stocks: () => "Looked at how the stocks have behaved",
  get_market_summary: () => "Looked at what the market holds",
  create_strategy: describeCreation,
  rename_strategy: args => `Renamed it to ${quoteText(readString(args.name))}`,
  add_rule: (args, result) =>
    readStrings(result.changes).length
      ? describeChanges(result)
      : `Added a rule: ${describeRule((args.rule ?? {}) as Args)}`,
  remove_rule: (_, result) => describeChanges(result),
  edit_rules: (_, result) => describeChanges(result),
  set_focus: describeFocus,
  confirm_rules: () => "Locked the rules and started the backtest",
  buy_without_research: () => "Made it ready to buy, with no research",
  propose_trade: args => {
    const action = readString(args.action);
    if (action === "close") return "Set up closing the strategy to confirm";
    if (action === "rebalance") return "Set up a rebalance to confirm";
    return `Set up ${action === "sell" ? "a sale" : "a buy"} to confirm`;
  },
  retry_research: () => "Started the research again",
  rerun_backtest: () => "Started the backtest again",
  keep_earlier_backtest: () => "Went back to the earlier backtest",
  open_strategy_notebook: args =>
    `Opened the ${readString(args.kind)} notebook`,
  add_to_research: () => "Added to the research notebook",
  submit_research: (_, result) => describeResearch(result),
  share_report: (_, result) =>
    appendIfSet("Made a link to the report", readString(result.url), ": "),
  revise_strategy: describeRevision,
  restore_strategy: () => "Restored it from the trash",
  change_funds: args => {
    const verb = args.direction === "add" ? "Added" : "Took out";
    return `${verb} ${readUsd(args.amount)}`;
  },
  sell: describeSale,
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
  const name = humanizeToolName(tool);
  if (isError) {
    const reason = getFirstLine(resultText).slice(0, MAX_ERROR);
    return `${name} failed: ${reason}`;
  }
  const describe = SENTENCES[tool];
  if (!describe) return `Called ${name}`;
  return describe(args, parseResult(resultText));
}
