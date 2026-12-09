# Connecting Sandworm ("Sign in with Sandworm")

Stocks does research and chat on Sandworm as the person, so it needs their login there. It gets it two ways, and keeps it in one place.

- **At sign-in.** The Dynamic sign-in already makes or finds their Sandworm account and returns their tokens. They are kept in the
  `sandworm_logins` table, sealed with a key made from `AUTH_SECRET`, one row per person. The browser never sees them.
- **Connect Sandworm.** When there is no login that works (never kept, or Sandworm no longer takes the refresh token), the API answers
  `401 "…Connect Sandworm again"` and the page sends the person to `/api/auth/sandworm/connect`. They sign in on Sandworm's own page
  (Google, GitHub, a wallet, anything it offers), say yes, and come back with a code that Stocks swaps, with its secret, for their login.
  That works for any way of signing in that Sandworm has, now or later, with no code here for each one.

A login that has run out is renewed from its refresh token. Sandworm replaces the refresh token each time it is used, so the row is locked
while it is renewed: two things asking at once renew it once. Signing out removes the row.

## Setting it up

1. On Sandworm's API, add Stocks to `OAUTH_APPS` (see its `.env.example`): an id, a secret (`openssl rand -base64 32`, two while changing it),
   and `https://<where Stocks is>/api/auth/sandworm/callback` as a redirect URL. Deploy that API first.
2. On the Stocks API set `SANDWORM_OAUTH_CLIENT_ID`, `SANDWORM_OAUTH_CLIENT_SECRET` (the same pair) and `APP_URL` (where people reach the
   web app, e.g. `https://stocks.example`). Without them Connect answers 503 and sign-in still works as it did.
3. The migration `SandwormLogins` runs when the API starts.

Accounts: the Stocks account id is the Sandworm account id. Connect refuses a login for any other Sandworm account than the one signed in
here, so approving as someone else can't attach their login to this account.

## One MCP server for an agent

An agent connected to the Stocks MCP also has every tool of Sandworm's own MCP server, as the same person, with no second sign-in. The Stocks
MCP asks the API for `GET /sandworm/mcp-access` (their login on Sandworm, renewed if it ran out) and opens Sandworm's server with it, only when
a tool list or call needs it. A Sandworm tool with the name of a Stocks one has `sandworm_` before it. Without a connection (or with no
`SANDWORM_MCP_URL`) the agent has the Stocks tools alone, and is told to connect Sandworm in the app if it asks for one of Sandworm's. Set
`SANDWORM_MCP_URL` on the Stocks API to Sandworm's `/mcp` address (the same as its `MCP_OAUTH_RESOURCE`).
