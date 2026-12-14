// Every call the API has for people, and the tool that does it for an agent. A call that is not here makes `parity.test.ts` fail, so
// the app can't gain something a person can do that an agent can't. A call an agent can't make is listed in `NOT_FOR_AGENTS`, with why.
export const TOOL_FOR = {
  "GET /strategies": "list_strategies",
  "POST /strategies": "create_strategy",
  "GET /strategies/trash": "list_trash",
  "GET /strategies/research": "list_strategies",
  "GET /strategies/attention": "get_attention",
  "GET /strategies/waiting": "list_research_requests",
  "GET /strategies/:id": "get_report",
  "PATCH /strategies/:id": "rename_strategy",
  "DELETE /strategies/:id": "delete_strategy",
  "POST /strategies/:id/revise": "revise_strategy",
  "GET /strategies/:id/compare": "compare_revision",
  "GET /strategies/:id/versions": "list_versions",
  "GET /strategies/:id/backtests": "list_backtests",
  "GET /strategies/:id/backtests/:runId": "read_backtest",
  "GET /strategies/:id/reports": "list_reports",
  "GET /strategies/:id/reports/:runId": "read_report",
  "POST /strategies/:id/versions/use": "use_version",
  "POST /strategies/:id/rebalance/preview": "preview_rebalance",
  "POST /strategies/:id/rebalance": "rebalance",
  "POST /strategies/:id/switch/preview": "preview_switch",
  "POST /strategies/:id/switch": "switch_to_revision",
  "POST /strategies/:id/close": "close_strategy",
  "POST /strategies/:id/restore": "restore_strategy",
  "POST /strategies/:id/purge": "purge_strategy",
  "GET /strategies/:id/status": "get_status",
  "GET /strategies/:id/brief": "get_strategy",
  "GET /strategies/:id/market": "get_market",
  "GET /strategies/:id/rules": "get_rules",
  "PUT /strategies/:id/rules": "edit_rules",
  "POST /strategies/:id/rules": "add_rule",
  "POST /strategies/:id/rules/remove": "remove_rule",
  "PUT /strategies/:id/focus": "set_focus",
  "GET /strategies/:id/agent/questions": "get_questions",
  "POST /strategies/:id/agent/questions/:messageId": "answer_questions",
  "GET /strategies/:id/test-plan": "get_test_plan",
  "POST /strategies/:id/confirm": "confirm_rules",
  "POST /strategies/:id/rerun": "rerun_backtest",
  "POST /strategies/:id/keep-earlier": "keep_earlier_backtest",
  "POST /strategies/:id/skip-research": "buy_without_research",
  "POST /strategies/:id/ready": "check_research",
  "POST /strategies/:id/retry": "retry_research",
  "POST /strategies/:id/research": "submit_research",
  "POST /strategies/:id/research/log": "log_research",
  "POST /strategies/:id/agent/reply": "save_reply",
  "POST /strategies/:id/agent/trades": "propose_trade",
  "POST /strategies/:id/agent/notebooks": "open_strategy_notebook",
  "POST /strategies/:id/agent/research-notes": "add_to_research",
  "POST /strategies/:id/share": "share_report",
  "POST /strategies/:id/funds": "change_funds",
  "POST /strategies/:id/sell": "sell",
  "GET /strategies/:id/activity": "get_activity",
  "GET /activity": "get_activity",
  "GET /markets/stocks": "list_stocks",
  "GET /markets/stocks/:symbol": "get_stock",
  "GET /markets/measures": "measure_stocks",
  "GET /markets/summary": "get_market_summary",
  "GET /baskets": "list_baskets",
  "GET /baskets/:id": "get_basket",
  "POST /baskets": "create_basket",
  "PUT /baskets/:id": "update_basket",
  "DELETE /baskets/:id": "delete_basket",
  "GET /invest": "list_investments",
  "GET /invest/:address": "get_investment",
} as const;

export const NOT_FOR_AGENTS = {
  "POST /invest/:address/plan":
    "Investing, collecting shares and taking money out are signed by the person's own wallet in the app, which an agent can't do for them",
  "POST /invest/baskets/:id/plan":
    "Deploying a basket is signed by the person's own wallet in the app",
  "POST /invest/baskets/:id/confirm":
    "Records the basket the person's wallet has just deployed from the app",
  "POST /invest/funds/plan":
    "Publishing a strategy as a fund is signed by the person's own wallet in the app",
  "POST /invest/funds":
    "Records the fund the person's wallet has just published from the app",
  "GET /invest/funds/addresses":
    "The public list of fund contracts, for the worker that trades them",
  "POST /invest/vaults/plan":
    "Making a strategy a private vault is signed by the person's own wallet in the app",
  "POST /invest/vaults":
    "Records the vault the person's wallet has just made from the app",
  "GET /invest/vaults/addresses":
    "The public list of vault contracts, for the worker that trades them",
  "POST /baskets/suggest":
    "The app's own agent choosing a basket's stocks from the person's words: an outside agent chooses them itself with list_stocks, then create_basket",
  "POST /oauth/register":
    "How an agent is connected (standard MCP sign-in): the agent registers itself",
  "POST /oauth/token":
    "How an agent is connected (standard MCP sign-in): the code is swapped for a token",
  "POST /oauth/approve":
    "How an agent is connected: the person answers the agent's request in the app, which an agent can't do for them",
  "GET /oauth/whoami":
    "The MCP server's own check that an agent's token is still good",
  "GET /health": "The API's own health check",
  "POST /auth/session":
    "Signing in is a person's wallet signature in a browser; an agent comes in with its token",
  "POST /auth/logout": "Ends a browser's sign-in; an agent has none",
  "GET /auth/sandworm/connect":
    "Sends a person's browser to Sandworm to say yes to Stocks; an agent has no browser, and comes in with its own token",
  "GET /auth/sandworm/callback":
    "Where Sandworm sends that browser back to, with the code Stocks swaps for the person's login",
  "GET /strategies/:id/agent":
    "The conversation with the app's own agent is a screen; an agent has a tool for each thing that agent can do (rules, activity, funds, sell)",
  "POST /strategies/:id/design":
    "The app's own AI designing a new strategy while the person watches; an agent designs one itself and passes the rules it wrote to create_strategy",
  "POST /strategies/:id/agent/stop":
    "The stop button for the app's own agent; an agent from outside stops by calling no more tools",
  "POST /strategies/:id/design/stop":
    "The stop button for the app's own design AI; an agent from outside designs on its own side",
  "POST /strategies/:id/agent/messages":
    "Talking to the app's own agent; an agent calls the tools it answers with (get_report, get_rules, change_funds, sell)",
  "POST /strategies/:id/agent/messages/:messageId":
    "A person's confirm or cancel of a step the app's agent proposed; an agent makes that call itself with change_funds or sell",
  "POST /strategies/:id/agent/log":
    "The MCP server's own mirror of what an agent did, told to the chat after each tool call; an agent doesn't call it, it just uses the tools",
  "POST /strategies/:id/wallet-trade/plan":
    "Buying, selling and closing with real test USDC is signed by the person's own wallet in the app, which an agent can't do for them. It sets the trade up with propose_trade, and the person confirms it",
  "POST /wallet/gas":
    "Tops up a person's own wallet with the test ETH it signs transactions with, when they press Get gas",
  "POST /strategies/:id/wallet-trade/confirm":
    "Records a transaction the person's wallet has just sent from the app",
  "POST /sandworm/notebooks/:workspaceId/:documentId/public":
    "A screen's link: it publishes a notebook unlisted so it opens with no Sandworm login. What an agent writes in a strategy's notebooks is published the same way by itself",
  "GET /sandworm/notebooks/:workspaceId/:documentId/view":
    "A screen: it draws a research notebook in the chat. An agent reads one with Sandworm's get_notebook, get_dashboard and get_run_results",
  "GET /sandworm/mcp-access":
    "This server's own way of opening Sandworm's MCP server as the person, so an agent has every Sandworm tool here; a tool would only hand the agent their login",
  "POST /sandworm/graphql":
    "Sandworm's own API for the app's screens, made with the person's login on Sandworm, which an agent doesn't hold; an agent has Sandworm's own MCP tools beside this server's for that",
  "ALL /sandworm/api/*":
    "Any other call to Sandworm's API for the app's screens, made with the person's login on Sandworm, which an agent doesn't hold; an agent has Sandworm's own MCP tools beside this server's for that",
  "GET /chat/ticket":
    "A ticket for the browser's live chat connection, which is a screen and not an action",
} as const;
