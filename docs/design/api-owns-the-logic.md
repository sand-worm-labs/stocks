# The API owns the logic; the web app only renders

Decided 2026-11-26, after an architecture review. The Next.js web app (`apps/web`) is kept slim: screens, routing, the wallet-connect
button and the pages' own state. The NestJS API (`apps/api`) is the one backend, for the web app and the MCP server alike. The model is
the main Sandworm web app (`sandworm-web/apps/web`).

## Decisions

| | Decision |
| --- | --- |
| What Next keeps | Screens, routing, the wallet-connect button and the pages' own state. Pages fetch from the API, in the browser or on the server with the person's cookie forwarded. No API routes, no business rules, no data of its own |
| Who calls the API | The browser, directly, as the person (session cookie, `credentials: "include"`). Not through Next. The service key shared by Next and the API goes away |
| One origin | The API is reached at `/api/*` on the web app's origin, through a rewrite in `next.config.ts`, as in the main Sandworm (`app.sandwormlab.xyz/api`). The cookie then needs no CORS and no cross-site setting |
| Sign-in | The API checks the wallet signature, makes the account and sets the session cookie. Next's proxy only checks that signed cookie to send a signed-out person to `/signin` |
| Agents | The MCP server and the agent OAuth endpoints (register, token, authorize context, confirm) are in the API. The "Connect to Sandworm Stocks" page is a thin page over them. The parity check runs against the API's routes |
| Demo strategies | Removed from the product, so only real strategies are shown |
| Naming | `strategy` everywhere instead of `portfolio`, with a `GLOSSARY.md` |

## Where it stands

| Step | State |
| --- | --- |
| The API knows who is asking: session cookie (`PersonGuard`), wallet sign-in and sign-out, the `/api` rewrite | Done, except `GET /me`, which the pages will need |
| The update seam: a strategy has a `revision`, and a save that names an old one is refused with 409 (migration `StrategyRevision`) | Done |
| Strategy lifecycle (create, confirm, finish, retry, rename, edit rules, share) | Done in the API |
| Research (producers, Sandworm client, brief, result) | Done in the API |
| Trading (start, funds, sell, the signed-approval check) | Done in the API |
| Agent OAuth and the MCP server | Done in the API. The web app's own API routes are gone |
| The ledger and a strategy's standing, owned by the API alone | Not started |
| The web app's server pages ask the API with the person's cookie | Not done. They still read strategies through the web's copy of the logic (`apps/web/src/lib/strategies`) and the service key (`/internal/strategies`). The realtime server (`apps/web/src/server`) and the agent consent page's request check also still use the web's `lib` |
| Demo strategies removed | Not done (`apps/web/src/_mockdata`) |
| `portfolio` renamed to `strategy` | Not done (about 1,170 uses in `apps/web/src` and `apps/api/src`) |

Once the pages ask the API, the web's copy of the logic, its file store and the service key are deleted.

## Before deploying

- Behind the rewrite, every browser request reaches the API from the web server's address. Set `TRUST_PROXY=true` on the API so the rate
  limit counts each person.
- The API needs the web app's `AUTH_SECRET` and `NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID`, as well as `SANDWORM_API_URL` and `REALTIME_WS_URL`.
- The person's Sandworm login is kept by the API, sealed, in `sandworm_logins` (see [Connecting Sandworm](../guides/sandworm-connect.md)).

## Testing while it moves

The API is tested against Postgres (`TEST_DATABASE_URL`) and the web app against a fake API, so the web app keeps working at each step.
