# Market maker

Our own stock market on Base Sepolia, and a tool that finds the pools the stocks trade in on Base. Testnet only: use a throwaway key that holds no real funds.

## Our own market

A pool for every stock, on the test network, that is ours: it holds its own funds, trades move its price, and nothing is copied from a mainnet. Three commands
(`src/market.ts`, `src/features/market/`), all reading the Stocks API and none reading a mainnet:

| Command | What it does |
| --- | --- |
| `pnpm market-create` | Gives every stock that has a price a test stock and a pool (`StockPool`, `apps/contracts/src/testnet`), and pours funds into it: test USDC and test stock, minted by the owner, to the depth of the real pool or `MIN_DEPTH_USD` (default $100,000) if that is deeper, in the proportion the price says. It only makes what is missing, and a pool that already holds funds is left alone. |
| `pnpm market-keep` | Every `KEEP_POLL_SECONDS`, trades each pool back to its stock's price when it has drifted by `KEEP_MIN_TICK_MOVE` ticks: a series of real swaps through `StockRouter`: a random number of them, from `KEEP_MIN_TRADES` to `KEEP_MAX_TRADES`, each moving the price a random share of the way, looking at the pool again before each, the last aimed at the price itself, and one more if the pool is still more than `KEEP_SETTLE_TICKS` off. |
| `pnpm market-check` | Says, for each pool, the price the stock should have and the price the pool quotes, and exits with an error when any is further apart than `CHECK_TOLERANCE_PERCENT`. |

`DRY_RUN=true` (the default) reads the prices and says what it would do, and sends nothing.

**Prices.** The price the web app shows, which the API takes from the deepest pool on Base. The API has one for only the stocks a pool on Base trades; for every other
stock it is the share's own price on Yahoo (`GET /market/quotes`), the real price of what the token stands for. A stock with neither has no pool.
A line in `price-overrides.json` (`{ "NVDAc": 0.9 }`) makes the keeper aim a pool at 90% of its price, to try a drop on purpose.

**Names.** A pool's stock is called what the real token is (`NVDAc`, with its company's name), so the only difference between the chains is the address. `BRK.Bc` is
`BRKBc` here, because the faucet takes letters and digits only.

**Deploying.** `apps/contracts`: `script/DeployStockFaucet.s.sol` (the stocks), a `TestUSDC`, and `script/DeployStockMarket.s.sol` (the factory and the router). Put their
addresses in `.env` (`FAUCET_ADDRESS`, `TEST_USDC_ADDRESS`, `STOCK_POOL_FACTORY_ADDRESS`, `STOCK_ROUTER_ADDRESS`), with the key of the account that deployed them, which owns
all of them, so it can make stocks and pools and mint the funds.

**A pool is a constant-product pool.** Its price is what it holds of each token, so every trade moves it, in proportion to the trade against its depth. It answers like
an Aerodrome Slipstream pool (`slot0`, `liquidity`, `observe`, `token0`, `token1`, `factory`, `tickSpacing`), so the vault and the rule modules read it unchanged. It
keeps a running total of its tick for the oracle, but only the last two ticks, so a window reaching further back is read as if the earlier tick had held all along.

**Cost.** A stock's pool takes about 2 million gas to make and fund (the stock, the pool, two mints and a sync), and a trade about 100,000.

## Finding the pools the stocks trade in on Base

`pnpm scan-pools` finds a stock's pools on the chain itself, because DexScreener lists only some of them. It reads every pool-creation event of the exchanges in
`src/infrastructure/base-mainnet/exchanges.ts` (Uniswap v3, Aerodrome Slipstream's three factories, Uniswap v4's pool manager) since the first stock was minted, and the lists
the Aerodrome factories keep of their pools (which reach pools made before the history an RPC serves). It keeps the pools that hold a stock, reads each one's price and depth at
one block, and writes them beside the stock in `deployments/base-mainnet/stocks.json` as `onchain`, deepest first (`deepestPool`), with the contract and Basescan links to check each.
By default it scans the stocks DexScreener found no pool for; `SCAN_ALL=true` scans all of them.

- **Depth is the active range, not the whole balance.** `depthUsd` is twice the quote token the pool holds across the prices it trades in now, which decides how far a trade moves the price. It does not match DexScreener's `liquidityUsd` (a pool's whole balance), and a v4 pool has no balance of its own to count.
- **A pool paired with a token it cannot price has no `depthUsd`.** It prices USDC, ETH and cbBTC. Most of the pools it finds that DexScreener lacks are Uniswap v4 pools against `wUSDC`, a wrapper that holds no USDC (`totalAssets()` is 0) and charges a 90% fee, or against a memecoin through a hooks contract; none is a market.
- **The events need an RPC that serves old blocks.** `https://base-rpc.publicnode.com` serves only about the last 23 days. The scan says so (`reachesStart: false` beside each stock, and a warning) rather than report no pool for a pool it could not see. Use an archive node as `MAINNET_RPC_URL` to scan from the first mint.
- **`SCAN_WATCH=true` starts from now.** It starts at the latest block and keeps reading, adding each new pool that holds a stock to the file as it appears. It reads only a few blocks at a time, so it works on a free RPC plan (`SCAN_LOG_RANGE=10` for Alchemy's); it finds new pools, not old ones.
- **A new exchange is a new entry in `exchanges.ts`**; the scan knows no exchange by name.

## Layout

Laid out as the Sandworm API is: `core`, `common`, `infrastructure` (one folder per outside system) and `features` (the logic, one folder per job).

```
src/market.ts                  our own market (pnpm market-create, market-keep, market-check)
src/scan-pools.ts              finds the pools of the stocks on Base (pnpm scan-pools)
src/core/config/               what is read from the environment: env helpers, the market's and the scan's config
src/common/                    the pool type and keys, the batches helper, and the log
src/infrastructure/
  stocks-api/                  the stocks and their prices, from the Stocks API
  base-mainnet/                reading Base: pool creation events, the exchanges' pool lists, a pool's price (v3, Slipstream, v4 through StateView)
  base-sepolia/                writing the test network: the wallet, the contracts' ABIs
src/features/
  market/                      the prices, making the pools and funding them, keeping them at their price, checking them
  scan/                        finding and measuring the pools the stocks trade in on Base
test/                          laid out as src/ is
```

## Run

```
cp .env.example .env     # fill in the Stocks API, the contracts and the key
pnpm install
pnpm market-create       # DRY_RUN=true by default; set DRY_RUN=false to send
pnpm market-keep
pnpm typecheck && pnpm test
```
