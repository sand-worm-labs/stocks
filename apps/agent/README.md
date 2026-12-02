# Stocks agent

The agent in the app's chat, built on [Mastra](https://mastra.ai). It works through the Stocks MCP server (`apps/mcp`) as any outside agent does, so it can do what the person can and no more. It holds no logic of its own and no database.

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

## What the model is not given

The tools that move money or can't be put back (`sell`, `change_funds`, `rebalance`, `switch_to_revision`, `close_strategy`, `delete_strategy`, `purge_strategy`) are left out, by the server's own `destructiveHint`. The MCP and API check every call too; this is the second lock. The agent previews and the person confirms.

| Setting | What it is | Default |
|---|---|---|
| `STOCKS_MCP_URL` | The MCP server | `http://localhost:4100/mcp` |
| `STOCKS_API_URL` | The API, asked who a token is for | `http://localhost:4000` |
| `SANDWORM_API_URL` | Sandworm's API, which the model is run through (its `/model-proxy`). It holds each person's OpenRouter key, spending limit and model, so this app holds no key | none, required |
| `MODEL_URL` | Where the model is reached instead, for a test | Sandworm's proxy |
| `AGENT_MAX_STEPS` / `AGENT_MAX_SECONDS` | Limits on one message | 12 / 180 |
| `LOG_LEVEL` | `debug`, `info`, `warn` or `error` | `info` |
| `PORT` | Port to listen on | `4200` |

Needs Node 22.13 or later and `zod` 4 (Mastra's MCP package requires it), which is why this is its own app and not part of the API.

## Following a message

Every message gets a `requestId`, and each step writes one line of JSON with it (`Answering`, `Connected to the Stocks MCP`, `Answered`, or why it was refused or failed), so `grep <requestId>` shows one message from start to end. What is logged is chosen where it is written: never a token, a key or the person's words. The API logs its half under `ModelChat` and `AgentKeys` (`docker compose logs api`).

## Code

`src/http.ts` takes the request, `src/chat.ts` answers it, `src/identity.ts` says who it is for, `src/tools.ts` connects the MCP and leaves out the tools that move money, `src/constants.ts` holds the limits and wording, `src/log.ts` writes the log. Formatting is Sandworm's own (`pnpm format`; `pnpm format:check` in CI).

## Tools that move money

The model has every tool the MCP offers. The seven that move money or remove something (`sell`, `change_funds`, `rebalance`, `switch_to_revision`, `close_strategy`, `delete_strategy`, `purge_strategy`, found by the server's `destructiveHint`) do not run when it calls them: `/chat` returns each as a `proposals` entry with its arguments spelled out, and the API shows it as the confirm card. Only when the person confirms does the API call `POST /tool`, which runs that one tool through the MCP as them. `/tool` refuses any tool that isn't one of those seven. The MCP and API check every call too (a rebalance still needs the approval its preview gave).
