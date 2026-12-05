# The subgraph: what is deployed

The app's database holds drafts only. Everything deployed on Base Sepolia, and everything that happens to it, is listed here:

- **Baskets** (a public one is an ETF), from both basket factories.
- **Vaults and funds**, from `VaultMaker`.
- **Actions**: every event of a basket, vault or fund, except ERC-20 allowances.

A vault or fund made without `VaultMaker` is announced nowhere, so it is not listed.

## Putting it on Subgraph Studio

1. Create a subgraph for Base Sepolia at https://thegraph.com/studio/.
2. In `apps/contracts/.env` set `GRAPH_DEPLOY_KEY=` (and `GRAPH_SLUG=` if the slug isn't `sandworm-stocks`).
3. `pnpm install --ignore-workspace && pnpm run deploy v0.0.1`
4. Put the query URL Studio shows in `.env` beside `docker-compose.yml`: `SUBGRAPH_URL=...`, then `docker compose up -d --build api`.

The free query URL allows 3,000 queries a day; the API asks at most once a minute.

## Trying it without Studio

`pnpm local` starts a graph node in Docker and puts the subgraph on it. The API in Docker reads it by default.
`GRAPH_RPC_URL=https://base-sepolia-rpc.publicnode.com pnpm local` if the default RPC is too slow.
Stop it with `docker compose -p stocks-graph down`.

## When a contract changes

- `VaultMaker` runs only the vault and fund code it was deployed with. After changing `StrategyVault` or `StrategyFund`: build, write the bytecode into
  `apps/api/src/infrastructure/chain/*.bytecode.ts`, deploy a new `VaultMaker` (take `vaultMaker` out of
  `apps/market-maker/deployments/base-sepolia/investing.json` and run `pnpm invest-setup`). That deploys a new `BasketFactory` with it. Put both new
  addresses in `apps/api/src/features/invest/invest.constants.ts`, and add them here as data sources **beside** the old ones, or what the old ones
  made drops out of the list.
- The addresses and start blocks are in `subgraph.yaml`.
