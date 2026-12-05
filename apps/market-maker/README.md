# Market maker

Our own stock market on Base Sepolia. Testnet only: use a throwaway key that holds no real funds.

## Our own market

A pool for every stock, on the test network, that is ours: it holds its own funds, trades move its price, and nothing is copied from a mainnet. Three commands
(`src/market.ts`, `src/features/market/`). They need no Sandworm API: the stocks and their prices come straight from Coinbase, DexScreener and Yahoo, which are public and
need no key. Nothing is traded or read on a mainnet node.

| Command | What it does |
| --- | --- |
| `pnpm market-create` | Gives every stock that has a price a test stock and a pool (`StockPool`, `apps/contracts/src/testnet`), and pours funds into it: test USDC and test stock, minted by the owner, to a random depth for each pool, between `DEPTH_MIN_USD` ($10,000) and `DEPTH_MAX_USD` ($1,000,000), in the proportion the price says. It only makes what is missing, and a pool that already holds funds is left alone. |
| `pnpm market-keep` | Every `KEEP_POLL_SECONDS`, trades each pool back to its stock's price when it has drifted by `KEEP_MIN_TICK_MOVE` ticks: a series of real swaps through `StockRouter`: a random number of them, from `KEEP_MIN_TRADES` to `KEEP_MAX_TRADES`, each moving the price a random share of the way, looking at the pool again before each, the last aimed at the price itself, and one more if the pool is still more than `KEEP_SETTLE_TICKS` off. |
| `pnpm market-local` or `pnpm market-sepolia` (both are `pnpm market-start --local` / `--sepolia`) | The whole market from nothing, in one command: makes a wallet, deploys the contracts, makes a test token and a pool for every stock, funds them, keeps them at their price, and prints every transaction as it lands. `--local` runs a chain of its own on this machine (anvil) that is kept between runs, and starts the block explorer on http://localhost:5100 when Docker is running; `--sepolia` uses Base Sepolia, asks before the first deploy and waits for the wallet to be given test ETH. Everything it makes is in `deployments/local` or `deployments/base-sepolia`: `wallet.json` (never committed), `addresses.json`, `market.json`, `report.json`. Run it again and it carries on. `--stocks N` limits it to the first N stocks. |
| `pnpm market-run` | Makes the pools, keeps them at their price, and says how it is doing every `REPORT_SECONDS`. So the market looks alive, every `ACTIVITY_SECONDS` (default 120) it also sends a real swap through `StockRouter` in `ACTIVITY_POOLS` random pools (default 20; 0 turns it off), moving each price up to `ACTIVITY_MAX_TICKS` ticks (default 6, 0.06%) either side of the real one. The moves are kept under `KEEP_MIN_TICK_MOVE`, so the keeper leaves them. At the current gas price that costs about 0.013 ETH a day. `pnpm market-forever` starts it again whenever it stops. |
| `pnpm market-check` | Says, for each pool, the price the stock should have and the price the pool quotes, and exits with an error when any is further apart than `CHECK_TOLERANCE_PERCENT`. |
| `pnpm market-simulate` | Does all of it on a chain of its own on this machine (Foundry's `anvil`), which is thrown away after: deploys the contracts from `CONTRACTS_OUT`, makes and funds every pool, checks the prices, moves every third pool away from its price on purpose, lets the keeper trade them back, and checks again. Every transaction is really made there, so the report of how many there were and the gas they took, priced at the gas price the chain in `TESTNET_RPC_URL` has now, is what the same run costs for real. It needs no key and no deployed contracts, and sends nothing to a real chain. |

## Baskets and funds

What the app's Invest page needs, on the same market (`src/features/invest/`, `src/invest.ts`). It reads `deployments/base-sepolia` (the addresses, the stocks and the wallet), so it needs no `.env`.

| Command | What it does |
| --- | --- |
| `pnpm invest-setup` | Deploys the stock registry and the basket factory (`apps/contracts`, run `forge build` first), records them in `investing.json`, and lists every stock of the market. Run again, it only lists what is missing. `DRY_RUN=false` to send. |
| `pnpm invest-keep` | **Keep this running while people invest.** Every `KEEP_POLL_SECONDS` (15) it runs a round of each basket with money waiting, buys the new money in each published fund and private vault into its stocks (a large amount in pieces over several rounds, so the pool's price doesn't move past its slippage), and sells what its stop rules say to. For a vault with the newer rules it also records each stock's new highs, leaves money alone on a day or at a price the rules don't buy at, and sends the answers to the rules that need price history (yes or no, one signal for each rule) to the vault's **reactive contract** on Reactive Lasna (`REACTIVE_RPC_URL`), which passes them on to the vault. For that the wallet needs REACT, and has to be the reactive contract's `sender`; a vault that names no reactive contract gets no signals. It asks the API (`STOCKS_API_URL`) which funds and vaults there are, and what each signal should say. |
| `DRY_RUN=false pnpm tsx src/invest.ts once` | One round of the same, then stops. |

Deploying again means changing `INVEST_MARKET` in `apps/api/src/features/invest/invest.constants.ts`. Do not run it beside `market-keep` with the same wallet: they would fight over transaction numbers.

`DRY_RUN=true` (the default) reads the prices and says what it would do, and sends nothing.

**Stocks and prices.** The stocks are the ones Coinbase has tokenized on Base (its public list, a token before it is even minted). A pool is kept at what the **real
token** costs, so that buying on the test network is like buying the real thing (`src/features/market/token-price.ts`): the token's price in its deepest pool on Base
mainnet (DexScreener) when that pool holds at least $10,000, and otherwise what its share last sold for on Yahoo times the shares one token stands for (`multiplier`
in Coinbase's list: 8 after an 8-for-1 split). When a real market and the shares are more than 10% apart, the pool is left as it is and the log says why. A stock with
neither price gets no pool. The real tokens are read at most once a minute, shares once in five (the first read of all 435 takes about a minute, as Yahoo is asked a few
at a time), and the list once in ten. Pools follow the price only while `market-keep` (or `market-run`) is running.
A line in `price-overrides.json` (`{ "NVDAc": 0.9 }`) makes the keeper aim a pool at 90% of its price, to try a drop on purpose.

**Names.** A pool's stock is called what the real token is (`NVDAc`, with its company's name), so the only difference between the chains is the address. `BRK.Bc` is
`BRKBc` here, because the faucet takes letters and digits only.

**Deploying.** `apps/contracts`: `script/market/DeployStockFaucet.s.sol` (the stocks), a `TestUSDC`, and `script/market/DeployStockMarket.s.sol` (the factory and the router). Put their
addresses in `.env` (`FAUCET_ADDRESS`, `TEST_USDC_ADDRESS`, `STOCK_POOL_FACTORY_ADDRESS`, `STOCK_ROUTER_ADDRESS`), with the key of the account that deployed them, which owns
all of them, so it can make stocks and pools and mint the funds.

**A pool is a constant-product pool.** Its price is what it holds of each token, so every trade moves it, in proportion to the trade against its depth. It answers like
an Aerodrome Slipstream pool (`slot0`, `liquidity`, `observe`, `token0`, `token1`, `factory`, `tickSpacing`), so the vault and the rule modules read it unchanged. It
keeps a running total of its tick for the oracle, but only the last two ticks, so a window reaching further back is read as if the earlier tick had held all along.

**Cost.** A stock's pool takes about 2 million gas to make and fund (the stock, the pool, two mints and a sync), and a trade about 100,000.

## Layout

Laid out as the Sandworm API is: `core`, `common`, `infrastructure` (one folder per outside system) and `features` (the logic, one folder per job).

```
src/market.ts                  our own market (pnpm market-create, market-keep, market-check, market-simulate)
src/core/config/               what is read from the environment: the market's config
src/common/                    the batches helper, addresses and the schemas that check them, the cache, and the log
src/infrastructure/
  market-data/                 the stocks Coinbase has tokenized, and their shares' prices on Yahoo
  base-sepolia/                writing the test network: the wallet, the contracts' ABIs
  multicall.ts                 many reads of the chain in a few requests
src/features/
  market/                      the prices, making the pools and funding them, keeping them at their price, checking them
  simulate/                    a chain of its own, the contracts deployed on it, and the whole market run there with a report of its cost
test/                          laid out as src/ is
scripts/                       the shell scripts: test-everything.sh (all the tests, with live output), market-start.sh (the whole market, with --local or --sepolia), run-forever.sh (starts the market maker again whenever it stops), local-chain.sh (what the first two share)
```

## Run

```
cp .env.example .env     # fill in the contracts and the key
pnpm install
pnpm market-create       # DRY_RUN=true by default; set DRY_RUN=false to send
pnpm market-keep
pnpm typecheck && pnpm test
```
