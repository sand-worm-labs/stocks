# Docs

How Sandworm Stocks is meant to work, and why. Conventions for the code are in [`CLAUDE.md`](../CLAUDE.md), and each app's own README
says how to run it.

## Before real money

- [The production checklist](production-checklist.md): the price rules, the safeguards in place on the test network, and what has to
  change and pass before trading on Base mainnet.

## Design

- [The API owns the logic](design/api-owns-the-logic.md): the web app only renders, and how far the move has got.
- [The agent and the life of a strategy](design/agent-and-lifecycle.md): revisions, rebalancing, and previews for money actions.
- [The agent's questions](design/agent-questions.md): the question card, and what the model decides and what code decides.
- [Research and backtests](design/research-architecture.md): a strategy's notebooks, the producers, and the report.
- [Quick buying and notebook research](design/quick-buy-and-notebook-research.md): buying without a strategy, and research shown as a
  notebook.

## Guides

- [Connecting Sandworm](guides/sandworm-connect.md): how Stocks gets a person's Sandworm login, and how to set it up.

## Reports

- [Strategy rules in a vault, Base Sepolia, 2026-12-05](reports/2026-12-05-vault-rules-testnet.md): which rules work on chain, and the
  open gas fault in `invest()`.

Rules for the onchain side are in [`apps/contracts/docs`](../apps/contracts/docs).

## Adding a doc

- **Design**: a decision and its reasons, with a "Where it stands" section kept up to date as the work lands.
- **Guides**: how to set up or do something, kept current.
- **Reports**: what was tested and seen, on a date. Named `YYYY-MM-DD-<subject>.md` and not updated afterwards.

When a doc no longer matches the code, update it or delete it.
