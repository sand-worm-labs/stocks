# Stocks agent

The one agent Stocks has: the app's chat and all of its research, built on [Mastra](https://mastra.ai). It works through the Stocks MCP server (`apps/mcp`) as any outside agent does, so it can do what the person can and no more. It holds no logic of its own and no database.

```
pnpm install
pnpm start   # POST /chat on :4200 (PORT to change), GET /health
pnpm test
```

## One message

`POST /chat` with `Authorization: Bearer <the person's agent token>` and `X-Sandworm-Token: <their login on Sandworm>`:

```json
{ "message": "How is it doing?", "strategyId": "…", "model": "anthropic/claude-sonnet-4.5", "earlier": [{ "role": "user", "content": "…" }] }
```

The model is sent with every message; the app keeps none. The answer is `{ "text": "…" }`. Streaming is not built yet.

What is attached to a message: the person (asked of the API's `/oauth/whoami`, which also finds a bad token before any model is paid for), the strategy whose chat it is, and the model they chose. The model is run through Sandworm as the person (their login travels in `X-Sandworm-Token`), so their key, spending limit and workspace stay Sandworm's. OpenRouter is told a hash of the person, never their id.

## Sandworm's tools

With `SANDWORM_MCP_URL` set on the API (`https://mcp.sandwormlab.xyz/mcp`), the Stocks MCP lists every one of Sandworm's own tools beside its own, as the person, once they have connected Sandworm in the app. The agent needs no setting for it.

## Research

A research request is led by the chat agent with Mastra sub-agents (`src/mastra/agents/research-team.ts`): it splits the question into parts and hands each to a researcher, all at once; hands their notes to a checker, which lists what is missing; sends researchers after that; then hands every note to a writer. The design agent hands its idea to a researcher the same way. With an Exa key a researcher can also run Exa's Deep Search (about 1.2 cents). It answers with a summary and key points and lists every source. Python is only for a backtest, or when asked for. Findings go in a Sandworm notebook. Research only reports: it never trades because of what it found.

- **Search and page reading** are Decodo's, and only those two of its tools are given to the model.
- **`browser_read`** opens one page in a real browser, for a page plain reading gets nothing from. It never clicks or types, and each read has its own browser.
- Without a key the tool is not there, and the agent says it can't.

## Settings

| Setting | What it is | Default |
|---|---|---|
| `STOCKS_MCP_URL` | The MCP server | `http://localhost:4100/mcp` |
| `STOCKS_API_URL` | The API, asked who a token is for | `http://localhost:4000` |
| `OPENROUTER_API_KEY` | A shared key for the model. A person's own key, which the API sends when it has `OPENROUTER_MANAGEMENT_KEY`, is used instead | none |
| `SANDWORM_API_URL` | Sandworm's API, which the model is run through (its `/model-proxy`). It holds each person's OpenRouter key, spending limit and model, so this app holds no key | none, required |
| `MODEL_URL` | Where the model is reached instead, for a test | Sandworm's proxy |
| `LEGWORK_MODEL` | The cheaper model the researchers and the checker run on. The person's own pick does the notebook research and the write-up | `anthropic/claude-haiku-5.5` |
| `AGENT_MAX_TOKENS` | The only limit on one message: the tokens of the agent and its sub-agents together. No step or time limit | 1000000 |
| `LOG_LEVEL` | `debug`, `info`, `warn` or `error` | `info` |
| `EXA_API_KEY` | Web search and page reading, through Exa | none: Decodo |
| `DECODO_API_KEY` | Web search and page reading, through Decodo, when there is no Exa key | none: no search |
| `BROWSERBASE_API_KEY` / `BROWSERBASE_PROJECT_ID` | `browser_read`: reads a page in a real browser, never clicks or types | none: no browser |
| `PORT` | Port to listen on | `4200` |

Needs Node 22.13 or later and `zod` 4 (Mastra's MCP package requires it), which is why this is its own app and not part of the API.

## Following a message

Every message gets a `requestId`, and each step writes one line of JSON with it (`Answering`, `Connected to the Stocks MCP`, `Answered`, or why it was refused or failed), so `grep <requestId>` shows one message from start to end. What is logged is chosen where it is written: never a token, a key or the person's words. The API logs its half under `ModelChat` and `AgentKeys` (`docker compose logs api`).

## Code

Laid out as a [Mastra](https://mastra.ai) project is, and a test sits under `test/` at the same path as what it tests.

| Where | Holds |
|---|---|
| `src/mastra/agents` | The agents: `stocks-agent` answers a message, `design-agent` designs a strategy |
| `src/mastra/instructions` | What each is told, with research on its own |
| `src/mastra/tools` | The agent's own tools, and the confirm cards for the ones that move money |
| `src/mastra/mcp` | The MCP servers it connects to: Stocks, and Decodo for the web |
| `src/server` | The request and the routes |
| `src/lib` | Browserbase, the stocks on Base, who a request is for, the log |

`src/config.ts` reads the settings once and `src/constants.ts` holds the limits and wording. Formatting is Sandworm's own (`pnpm format`; `pnpm format:check` in CI).

## Tools that move money

The model has every tool the MCP offers. The seven Stocks tools that move money or remove something (`sell`, `change_funds`, `rebalance`, `switch_to_revision`, `close_strategy`, `delete_strategy`, `purge_strategy`, found by the server's `destructiveHint`), and Sandworm's that delete, publish, schedule or set a secret (named in `src/constants.ts`, as Sandworm doesn't mark them), do not run when it calls them: `/chat` returns each as a `proposals` entry with its arguments spelled out, and the API shows it as the confirm card. Only when the person confirms does the API call `POST /tool`, which runs that one tool through the MCP as them. `/tool` refuses any tool that isn't one of those. The MCP and API check every call too (a rebalance still needs the approval its preview gave).
