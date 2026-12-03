# Quick buying and notebook research

Getting from "I have money" to "I own the stock" should be fast and flexible. Research is there when wanted and never in the way.
There are no 1–5 steps.

## Buying

"Buy Nvidia" or "buy $300 of Nvidia, Apple and Tesla" is enough. It is bought once and held: no rules, research or strategy is
required.

## Research: the agent decides, the user can choose

- The agent can search the web, run SQL, write custom Python, or mix them.
- A vague brief, one where it would have to guess the question or what to invest in, gets one short follow-up first. A clear one is
  researched at once: web search first, then the notebook.
- It tells the user this, and does what they ask for. If they have already said how, it doesn't ask again.
- No hard-coded research steps, suggestions or wording. The agent writes them to fit the question.
- There are no fixed step lists and no progress that ticks through them.

## The Sandworm notebook is the proof

- All research goes into one notebook, and the user sees it fill in.
- Web: a markdown cell with what was found and the link it came from.
- Python: the code, run in the notebook, with its output below it.
- SQL: the query, run in the notebook, with its results below it.
- Anything else: the same, showing what was done and what came out.
- Every cell names its source: a link, or the data it read.
- A number the agent states must be visible in a cell. Code that hasn't run, or failed, proves nothing, and the agent says so.
- If it found no source, it says so.
- Web figures are labelled as found on the web, not as tested results.
- Web search uses Decodo's hosted MCP server (`apps/agent/src/mastra/mcp/decodo-mcp.ts`).

## What Stocks shows

The notebook holds everything. Stocks shows what was said, the charts and analysis steps, and errors. It doesn't show the agent's
thinking, or cells that only set up, import or load (titled "Setup: …"). The rule is in `apps/api/src/features/research/shown-parts.ts`.

## Not yet

- No actions from research: no suggested trades, and no buying or selling from what was found. It only reports.

## Rules

- A backtest is never run unless the user explicitly asks for one.
- Research, rules and backtests are all optional.
- A buy the user asks for still needs one Buy tap and a wallet signature.
- Anything a person can do in the app, an agent can do through the MCP server.
