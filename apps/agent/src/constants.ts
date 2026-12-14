// The values this app runs on that are not settings: limits on what it will take in, and the names it speaks to others in. Each is here so it
// can be found and changed without reading the code around it.

// What one request may hold
export const MAX_BODY_BYTES = 200_000;
export const MAX_MESSAGE_CHARS = 4000;
export const MAX_STRATEGY_ID_CHARS = 100;

// A strategy's id is a word, then dashes and letters. It is put in the agent's instructions, so nothing else gets in.
export const STRATEGY_ID_PATTERN = /^[\w-]+$/;
export const STRATEGY_ID_HINT = "A strategy id is letters, digits and dashes";
export const MAX_EARLIER_TURNS = 40;
export const MAX_TURN_CHARS = 20_000;

// A model is written as OpenRouter writes it: provider/name, and a name may carry a version, a tag such as :free, or a dot
export const MODEL_PATTERN = /^[\w.-]+\/[\w.:-]+$/;
export const MODEL_PATTERN_HINT = "A model is written provider/name";

// Where the person's login on Sandworm arrives, in a header and never the body, so it isn't in anything that logs a body. The
// model is run through Sandworm with it, as the person.
export const SANDWORM_TOKEN_HEADER = "x-sandworm-token";

// Where the person's own key for the model arrives, when the API gives them one. The model is then run on it and their credit.
export const MODEL_KEY_HEADER = "x-model-key";

// Where Sandworm's proxy to the model is, under its API
export const MODEL_PROXY_PATH = "/model-proxy";
// OpenRouter itself, for when this app has its own key
export const OPENROUTER_URL = "https://openrouter.ai/api/v1";

// How this app is named to OpenRouter, which shows it beside the usage on the workspace's key
export const APP_TITLE = "Sandworm Stocks";
export const OPENROUTER_PROVIDER = "openrouter";

// How a person is told apart in OpenRouter without being named: the start of a hash of this and their id, as long as this. It is
// sent as the `user` of each model call, so one person's usage reads together there.
export const ANONYMOUS_ID_SALT = "stocks-agent";
export const ANONYMOUS_ID_LENGTH = 24;

// The MCP server's tools are named for the server they come from, so a tool is `stocks_sell` here and `sell` there
export const MCP_SERVER_NAME = "stocks";
export const TOOL_PREFIX = `${MCP_SERVER_NAME}_`;

// What only an agent from outside is given: handing research back and telling of it (the app runs its own), copying the conversation into the
// chat (the app keeps it), and making a strategy (the app's agent works in the chat of one that exists)
export const OUTSIDE_ONLY_TOOLS = [
  "submit_research",
  "log_research",
  "save_reply",
  "create_strategy",
  // The app's agent changes one rule at a time (add_rule, remove_rule): sent the whole list, a model drops rules it wasn't asked to
  "edit_rules",
  // A basket belongs to no strategy, and this chat is about one. The basket page asks the agent for itself (/basket).
  "list_baskets",
  "get_basket",
  "create_basket",
  "update_basket",
  "delete_basket",
];

// The most stocks one basket holds, as the API has it
export const MAX_BASKET_STOCKS = 500;

// Stocks tools that take nothing away but can't be taken lightly, so the person confirms them as they do money steps. Each says on its card
// what it will do, as its name alone doesn't.
export const STOCKS_ASKS_FIRST = new Map([
  ["confirm_rules", "Locks the rules and runs the backtest"],
  ["rerun_backtest", "Runs the backtest again; earlier ones are kept"],
]);

// A Sandworm tool with the name of one of the Stocks tools is listed with this in front of it
export const SANDWORM_PREFIX = "sandworm_";
// Sandworm's own tools, which the Stocks MCP lists beside its own, don't say which of them can't be taken back, so they are named here:
// these delete, overwrite a secret, make something public or keep spending credits.
export const SANDWORM_ASKS_FIRST = new Set([
  "delete_notebook",
  "delete_cell",
  "delete_file",
  "delete_comment",
  "delete_env_var",
  "set_env_vars",
  "publish_notebook",
  "schedule_notebook",
]);
// A tool whose values are secrets shows only their names on the card
export const SECRET_SETTING_TOOL = "set_env_vars";

// A tool name as the MCP writes it, and the most a value is shown of on the card the person confirms
export const TOOL_NAME_PATTERN = /^[a-z][a-z_]*$/;
export const MAX_TOOL_NAME_CHARS = 60;
export const CARD_VALUE_CHARS = 80;
export const MAX_CARD_ROWS = 8;

// The most of a tool's failure that is logged: enough for the reason, not for everything it was sent
export const MAX_LOGGED_ERROR_CHARS = 300;

// How long to wait when asking the API who a token is for
export const WHOAMI_TIMEOUT_MS = 10_000;

// How long to wait for the stocks on Base, and the most a search tells the model of them
export const MARKET_TIMEOUT_MS = 15_000;
export const SEARCH_RESULTS = 15;
// The most stocks one strategy is given to test
export const MAX_CHOSEN_STOCKS = 12;

// The most things a design shows from its research, so it stays something a person reads
export const MAX_FINDINGS = 4;

// Exa's search API, which searches and reads the web when it has a key. How many pages a search gives, and how much of each.
export const EXA_URL = "https://api.exa.ai";
export const EXA_RESULTS = 8;
export const EXA_RESULT_CHARS = 1_500;
export const EXA_PAGE_CHARS = 20_000;

// Decodo's hosted MCP server, which searches the web. Only its tools that read are given to the model.
export const WEB_SEARCH_URL = "https://mcp.decodo.com/mcp";
export const WEB_SEARCH_SERVER_NAME = "web";
export const WEB_SEARCH_TOOLS = ["search", "scrape_as_markdown"];
export const WEB_SEARCH_TIMEOUT_MS = 60_000;
// The client gives up after 3 seconds unless told, which Decodo's server can take longer than
export const WEB_SEARCH_CONNECT_TIMEOUT_MS = 15_000;

// How long a page may take to load in the browser, and the most of its text the model is given
export const BROWSER_PAGE_TIMEOUT_MS = 30_000;
export const BROWSER_SESSION_SECONDS = 60;
export const BROWSER_TEXT_CHARS = 20_000;

// The most buttons offered under one answer, and the longest one may be. The model is asked for ten words; this only stops a
// paragraph being put on a button.
export const MAX_SUGGESTIONS = 4;
export const MAX_SUGGESTION_CHARS = 120;

// What is said when the work stopped before the model had words for it: out of time or out of steps
export const CUT_SHORT =
  "I stopped before I could finish, so don't take this as done. The steps above show what was and wasn't changed.";

// How often one tool may fail in a turn before it is no longer run: a model that gets a call wrong this often goes on getting it wrong
export const MAX_TOOL_FAILURES = 3;

// What the person is told when a message can't be answered
export const MESSAGES = {
  signIn: "Sign in to Sandworm Stocks",
  signInAgain: "That sign-in isn't valid any more",
  signedOutOfSandworm: "Sandworm has signed you out. Sign in again",
  badRequest: "Send { message, strategyId, model }",
  badToolRequest: "Send { tool, args }",
  notConfirmable: "That tool is not one that waits for a confirmation",
  notAvailable: "That tool is not available",
  waiting:
    "Not done yet. This changes money or removes something, so the person has been asked to confirm it in the chat. Say plainly what you proposed and stop. Do not call it again and do not say it has been done.",
  badDesignRequest: "Send { idea, model }",
  badBasketRequest: "Send { request, model, current? }",
  tookTooLong:
    "That took too long, so it was stopped. Ask again, or in smaller steps.",
  toolsUnavailable:
    "The Stocks tools could not be reached, so nothing was done. Try again in a moment.",
  wentWrong: "Something went wrong on our side",
  outOfCredit:
    "You're out of AI credit, so the AI couldn't answer that. Buy credits in Sandworm under Settings > Credits.",
  notFound: "Not found",
  usePost: "Use POST",
} as const;

// Research is searched, judged and searched again at most this many times, so it can't run up a bill
export const MAX_RESEARCH_ROUNDS = 3;
export const MAX_RESEARCH_GAPS = 3;
export const MAX_QUERIES = 4;
// What of the pages found is put before the judge and the agent, and in all of how much text
export const MAX_RESEARCH_PAGES = 30;
export const MAX_CHECKED_CHARS = 48_000;
// The most times one message is researched
export const MAX_RESEARCH_CALLS = 2;
// After this share of a message's time the model may call no more tools, and writes its answer
export const WRITE_UP_SHARE = 0.75;
// The share of a message's time that may go on searching. The rest is for writing the answer.
export const SEARCH_TIME_SHARE = 0.4;
