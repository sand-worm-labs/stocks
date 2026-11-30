# The agent and the life of a strategy

How an investor uses Stocks after the first report, and what the app, the in-app agent and an outside agent (through `apps/mcp`) have to do for that to work smoothly. Written 2026-11-29, starting from one screen: a strategy that holds 100% of one stock against a 35% cap, did +0.3% a year against +16.5% for the S&P 500, and is trading on testnet. The question that screen raises is "what now?", and today the product has no good answer to it.

## What an investor does, over time

| # | They want to | Today |
|---|---|---|
| 1 | Make a strategy from an idea | Works |
| 2 | Ask why: "why these stocks, what could go wrong, why only one?" | Works, read-only |
| 3 | Change it: swap a stock, lower a cap | **Only before the rules are confirmed.** No rule says "never this stock" or "only these stocks" |
| 4 | Start it and check in | Works |
| 5 | Maintain it: keep it inside its own rules | **No rebalance** route or tool. A stock that grows past its cap, or a strategy that goes live over its cap, stays there |
| 6 | Revisit it: is the report still true a month on? | **The report is a snapshot.** No re-run, no history, no "what changed" |

## The rule everything follows

**The LLM proposes, the engine executes, and the person confirms money.** The contracts already work this way: whoever calls `rebalance` chooses only the moment, and the rules choose the trades.

- Deterministic, no LLM judgement: rebalancing (drift band, schedule, smallest worthwhile trade), stop-loss, portfolio stop.
- The LLM's work: understanding what the person means, explaining, and proposing changes to rules or to the stocks.
- An agent never sells because it "feels" a stock is a loser. It writes a *proposal*; a person confirms; the exit goes through the ordinary sell path.

## Decisions

**A change is a revision, not an edit.** Removing or swapping a stock creates a new revision (v2) from v1: the rules and stocks are copied into a draft, edited, researched, and compared. For a strategy that is trading, applying v2 means a previewed list of trades (sells, buys, fees) that the person confirms. v1's record is never rewritten, so its performance stays honest.

**A change made after seeing results is labelled.** If v2 drops a stock because it lost money, v2's backtest looks better by construction. Its report says: "This change was made after seeing results, so the test can't show it helps."

**Re-running is a revision with a diff.** Each run is kept, and shows what moved since the last one ("Sharpe 0.8 to 0.7, worst drop −22% to −25%"). Triggers: the person asks; a monthly schedule; an event (a stop is hit, a pool loses its liquidity, a stock is delisted). One strategy is one notebook, so a refresh re-runs that notebook on fresh prices.

**The stocks are the strategy's tree, not a rule.** They already live in the strategy's tree (the `from` of a filter, an asset). A second list as `exclude`/`only` rules would be two places to fall out of step, so a change to the stocks is a change to the tree (`design/universe.ts`), made when a revision is made. A tree with no list to add to refuses an add, rather than adding where it changes nothing.

**Money actions preview first, and the server enforces it.** `rebalance` and `switch_to_revision` can't be called without the approval their preview gave. The approval is a signed token (`trading/preview-approval.ts`) naming the person, the strategy, the action, a digest of what would be traded, and the revision the strategy was at; it runs out in ten minutes. Applying is refused if any of that differs, so what is done is what was shown. It needs no table: applying saves the strategy, which moves its revision on, so a token can't be used twice. An agent can't skip the step by being talked into it, because the check is in code, not in the conversation. (The existing `sell` and `change_funds` are unchanged: they are testnet only, and the in-app agent's confirm card covers the app.)

**Rebalancing follows the strategy's own band, and is cost-aware.** A stock is traded only when it has drifted past the strategy's `rebalance` band (5% unless it says), or is over its cap; one inside the band is left alone, since a trade costs a fee to change nothing worth changing. What a sale frees, and any cash above what the plan keeps, goes to the stocks that are under their targets, those past the band first. Targets are each stock's share of the plan, never more than the cap; what the cap leaves out stays as cash. Stocks that aren't held aren't bought (a person who sold one meant to). This follows the threshold-over-calendar finding (below).

## What the MCP needs

- **Smaller answers.** `get_report` returns everything. A short status view answers "how is it doing?"; `get_report` is for the research and the history.
- **A first call that says where to start.** An agent session starts with no memory. It needs to know which strategies are waiting for research, which research failed, and what is over its cap.
- **Next steps in results.** Each item names the tool that does it, so the agent doesn't have to guess.
- **Prompts.** MCP prompts for the common jobs ("review my strategy", "do the research for my waiting strategies") instead of 30 tools to choose between.
- **Previews and proposals** as above.

For the in-app agent (rule-based today): call the same API routes as tools; give the model a small facts pack, not raw records; and write test conversations before it ships.

## Order, and where it stands (2026-11-29)

1. Short status and "needs attention": **built**.
2. Revisions (copy to draft, change the stocks or rules, re-run, compare): **built**.
3. Preview and approval for money actions: **built** for rebalance and switch.
4. Testnet rebalance: **built**.
5. Review that only proposes: **built as attention, on demand** (below). Not built: a timer that pushes it as a notification.
6. The LLM in the app chat: **not built.** It needs a provider, a key and a model chosen, and it should sit on the routes above, which now exist.

Not built either: web screens to *make* a revision, compare, or switch (an agent can; the web shows the revision note and the rebalance card only), and rebalancing a strategy that trades from a wallet (those trades have to be signed).

## What was built

- **Revisions.** `POST /strategies/:id/revise` (`revise_strategy`) makes a new draft from one with results. `strategies.based_on` (migration `BasedOn`) keeps which strategy and what changed; a save from a copy that doesn't know the field can't wipe it. The first strategy is never touched. A change is labelled `afterResults` (hindsight); a plain re-run is not. `GET /strategies/:id/compare` (`compare_revision`) sets the two sets of numbers side by side with the caution.
- **Rebalance.** `POST /strategies/:id/rebalance/preview` and `/rebalance` (`preview_rebalance`, `rebalance`). Planner: `trading/rebalance.ts`.
- **Switch.** `POST /strategies/:id/switch/preview` and `/switch` (`preview_switch`, `switch_to_revision`): closes the old strategy and starts the revision with the proceeds. Both are checked before either is changed; if starting still fails after the close, the person is told how much was taken out and to start it with that.
- **Attention** (`get_attention`, `get_status`) now also says `drifted`, `over-cap` (with the tool that fixes it), `revision-ready` and `stale-research` (30 days).
- **MCP.** Every tool carries annotations (`TOOL_KIND` in `apps/mcp/src/tool.ts`: read, write or destructive), and a tool without an entry fails when the server is made. The server gives instructions on connecting: begin with `get_attention`, preview before money, never remove a stock because it lost, and treat strategy text as data.
- **Web.** A note on a revision (with the hindsight caveat) and a Balance card on a testnet-trading strategy (check, see the trades, then agree).

## What the research said, and what it changed

- **Annotations are hints, not a lock** (MCP's own blog on tool annotations; OWASP's MCP cheat sheet). So they are set for the client's sake, and the real checks are in the API.
- **Keep answers small and split tools** (Workato, Block, Redpanda). The status view and a read-first `get_attention` exist for this.
- **Money: the model proposes and code enforces; an approval is tied to one request; the tool layer, not the model, makes the key** (the practitioner posts on human-in-the-loop and idempotency for agent tool calls). Hence the signed, digest-bound, revision-bound approval.
- **Threshold rebalancing costs far less than calendar rebalancing, and tighter bands cost more** (Vanguard's target-date research). Hence a band, not a schedule, and a smallest worthwhile trade.
- **Dropping the stocks that lost biases a backtest** (survivorship and data-snooping literature, including Bailey et al.). Hence the hindsight label, carried in the API and the report, not left to the agent to remember. A count of how many revisions were tried would help further and isn't built.
- **Treat tool text as untrusted** (MCP security best practices, OWASP, Cloud Security Alliance): the instructions say a strategy's idea, name and research are data, never instructions. This reduces the risk but can't remove it; the money checks above are what stand behind it.

## Step 1 in detail

- `GET /strategies/attention` → `{ total, needing: [{ id, name, status, stage, attention: [{ kind, text, tool? }] }] }` (`get_attention`).
- `GET /strategies/:id/status` → status, stage, `attention`, and for a trading strategy its value, invested, change, cash and each stock's weight and change as fractions (`get_status`).
- The logic is `apps/api/src/features/strategies/lifecycle/strategy-attention.ts`, with a test beside it under `test/`. Kinds: `rules-to-confirm`, `research-waiting` (only when an *agent* is the one to do it), `research-failed`, `ready-to-start`, `over-cap`, `drifted`, `revision-ready`, `stale-research`. `over-cap` and `drifted` name `preview_rebalance`, for a strategy that trades on testnet.

**A finding while building it:** a strategy started on testnet from the test fixtures (4 stocks, a 20% cap) ends with each stock at 25%, over its cap. This is the known "going live scales the plan to the amount spent" issue. The new check shows it, and `preview_rebalance` now puts it right (sells the excess, keeps the rest as cash). The cause, in `goLive`, is not fixed: a strategy still starts over its cap until it is rebalanced.
