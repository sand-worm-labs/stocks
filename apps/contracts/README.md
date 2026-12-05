# Stocks contracts

Foundry project for the onchain side of Sandworm Stocks, built on [Reactive Network](https://dev.reactive.network) reactive contracts: a reactive contract watches events on one chain and, when one matches, asks the Reactive Network to call a contract on another chain.

The design, and the reason for every decision in it, is in [ARCHITECTURE.md](ARCHITECTURE.md), and drawn in [docs/architecture.html](docs/architecture.html) (open it in a browser).

```
src/    the contracts: aerodrome/ (stop-loss), vault/ (a strategy's money and rules), signals/ (what the app tells the vault), blocks/ (a strategy as a tree of contracts), erc7579/ + account/ (the plugin host), guards/ + executors/ (its modules), registry/, pricing/, rules/, factory/, basket/ (many stocks as one token), fund/ (pooled money in a strategy, and the research that makes something a fund), testnet/
test/   forge tests
script/ deploy scripts, when there are some
lib/    forge-std and reactive-lib, as git submodules
```

## Setup

Needs [Foundry](https://getfoundry.sh). From the repo root, once:

```bash
git submodule update --init --recursive
cd apps/contracts
cp .env.example .env     # then fill it in
```

```bash
forge build
forge test
forge fmt
```

## Debugging off-chain

`tools/reactive.sh` does everything the [debugging page](https://dev.reactive.network/debugging) does with `cast`: `callbacks <reactive tx>` (did the callback arrive, and why not), `status`/`debt`/`reserves` for a reactive or callback contract, `fund` (`depositTo`), `cover-debt` and `nonce`. What only reads runs at once; what spends funds needs `--yes`. `tools/reactive.sh --help` lists them.

## How a reactive contract works

There are always two contracts:

| | Lives on | Does |
|---|---|---|
| **Reactive contract** (`AerodromeStopLossReactive`) | The Reactive Network (Lasna for testing) | Subscribes to an event on an origin chain. For each match its `react` runs and emits a `Callback`. |
| **Callback contract** (`AerodromeStopLossCallback`, or `StrategyVault`) | The destination chain, such as Base | Receives the call the Network makes for that `Callback`, and does the work. |

Things that are easy to get wrong:

- A reactive contract exists twice, once on the Network, where it subscribes, and once in a ReactVM, where `react` runs. `AbstractReactive` sets `vm` to say which copy this is; subscribe only when `!vm`, and mark `react` `vmOnly`.
- The first argument of the callback's function is overwritten by the Network with the reactive contract owner's address. Keep it as the first argument and check it with `rvmIdOnly`, or anyone's reactive contract could call yours.
- Only the chain's Reactive callback proxy may call a callback contract (`authorizedSenderOnly`). Take its address as a constructor argument: it is different on every chain.
- Both sides pay for what they do. A reactive contract needs a balance on the Network, and a callback contract needs a balance on the destination chain to cover its callbacks.

The list above is the older (Legacy) Reactive API, which the Aerodrome stop-loss still uses. Lasna now runs the Omni API, where a callback's first argument is the reactive contract's own address and a contract is called by `requestCallbackV_1_0`. `reactive/VaultReactive` is written for Omni.

## A strategy's vault

`vault/StrategyVault` holds one strategy's money and holds to its rules. A private vault is one; a published fund (`fund/StrategyFund`) owns one. The app turns a strategy's rules into the constructor's `Rules` and `MoreRules` (`apps/api/src/features/invest/vault-terms.ts`), and every one of the app's 20 rule types has a place there.

| Rule | How the vault holds to it |
|---|---|
| budget, max-per-buy, max-invested, max-weight, min-liquidity | refuses a deposit or a buy that breaks it (max-per-buy is checked on each deposit) |
| approval | buys wait for `approveBuying(amount)` from the owner. A fund can't ask, so it leaves this one out and says so |
| limit-buy, limit-sell | compares the pool's price with the stock's limit |
| stop-loss, take-profit, trailing-stop, portfolio-stop | checks the condition itself from the pool's price, then sells |
| min-hold | take-profit, limit sells and signalled sales wait; protective exits don't |
| sell-by | from that moment everything is sold and nothing is bought |
| schedule | `TradingCalendar` works out the day in New York from the block's time. No market holidays, as in the app |
| condition, buy-dip, buy-when, sell-when, sell-on-fall | **need price history the chain doesn't have.** The app works them out and sends the answer as a signal through the owner's reactive contract (see below). It counts for one day. The vault enforces it but can't check it |

For those last five the person trusts the app's signal key: it can open or close a buy of money already waiting, and it can start a sale only when the strategy has a sell rule, of the share fixed at deployment.

**What a key of ours can do, if stolen.** Neither the executor nor the signal key can take money out, or trade at will. A buy only spends money the owner put in and that has not been bought with yet, so each dollar goes into the stocks at most once: after a sale it stays in cash. A sale needs its rule to say so. The signal key can claim a sell condition that is not true, which turns stock into cash inside the vault (at most one signalled sale a day for each stock and rule). The owner turns signals off with `setReactive(0)` on the vault or `setSender(0)` on the reactive contract.

An exit too large for the pool's slippage limit is sold in pieces over several calls.

`reactive/VaultReactive` watches one vault: its deposits, its stocks' pools' swaps and, optionally, a Reactive cron. On each it asks for `onReactiveCallback`, which records highs, sells what a rule says to and buys waiting money. Anyone's callback is refused unless the owner named that contract with `setReactive`. Constructor: `(chain id, vault, pools, cron topic or 0, signal sender or 0)`, deployed with a balance on the Network; the vault needs a balance on the destination chain's callback proxy (`depositTo(vault)`).

**Signals** come in through the same contract, never straight to the vault. The app's signal key (`sender`) calls `sendSignal(stock, code, value, asOf)` on the Network; the reactive contract asks for `onReactiveSignal`, and the vault takes the answer in and runs its rules at once.

| Code | What it asks | value |
|---|---|---|
| 1 | do the buy conditions hold? | 1 yes, 0 no |
| 2 | is the sell condition met? | 1 yes, 0 no |
| 3 | has the price fallen as far as the rule says? | 1 yes, 0 no |

`asOf` is when the app worked the answer out. An answer counts for a day from then, and one that is not newer than the answer held is ignored. A vault with no reactive contract gets no signals, so those five rules do nothing for it: it neither buys on a condition nor sells on one.

Not audited. Test money only.

## Aerodrome stop-loss

`src/aerodrome/` holds a stop-loss for one stock token, watched from its Aerodrome pool. It is the contracts side of the app's `stop-loss` rule (sell a stock that has fallen a fraction below what was paid for it).

| Contract | Lives on | Does |
|---|---|---|
| `AerodromeStopLossReactive` | Reactive Network | Subscribes to the pool's `Sync` event, works out the stock's price in USDC from the reserves, and when it is at or below the stop price asks for one callback. |
| `AerodromeStopLossCallback` | Base | Sells the owner's stock for USDC on Aerodrome and sends the USDC straight back to them. |

Both are **personal deployments**: the person deploys them both, from the same account. The callback only ever moves the deployer's tokens, only to the deployer, and only accepts calls from the Reactive callback proxy for that same deployer.

To use one:

1. Work out the stop price: **entry price × (1 − the rule's limit)**, in USDC per whole stock token with 18 decimals. A stock bought at 100 with a 10% stop is `90e18`.
2. Deploy the callback on Base, then the reactive contract on the Reactive Network pointing at it (constructor arguments are in the contracts' doc comments).
3. From the wallet, **approve the callback** to spend the stock token. The amount approved is the most that can be sold; it sells that or what the wallet holds, whichever is less.

What it does not cover, on purpose:

- **Classic pools only.** It reads `Sync(uint256,uint256)`, which classic (non-stable, V2-style) Aerodrome pools emit. A Slipstream (concentrated-liquidity) pool emits `Swap` with a price field and needs its own contract. Check which kind a stock's pool is first.
- **Spot price.** A big trade can move the pool's price for a moment. The callback refuses a sale that brings in less than the price the stop saw, less the slippage given at deploy, which limits the damage but not the trigger.
- **Once.** After it fires, `triggered` stays set. A new stop is a new deployment.
- **Only tested against stand-ins.** The tests use mock tokens and a mock router. The event, the route format and the router call were checked against Aerodrome's source on GitHub, but nothing has run against the real Base contracts yet. Add a fork test (`forge test --fork-url $BASE_RPC_URL`) before a real key goes near it.

## Test stocks and their faucet (test networks only)

Base has no tokenized stocks on its test networks, so `src/testnet/` makes stand-ins. The `StockFaucet` starts with none: anyone makes a stock, with a name of their own or a random one, and then claims it. Each is a `TestStock` with the real tokens' **8 decimals**, and only the faucet can mint it. The faucet refuses to deploy on Base mainnet or Ethereum.

| Call | Does |
|---|---|
| `createStock(name, symbol)` | makes a stock with that name and symbol (3 to 12 letters and digits, used once), and gives the maker the first claim |
| `createRandomStock()` | makes one with a name and symbol made up from two words, such as "Test Nova Dynamics" and `tNODYc` |
| `claim(token)` / `claimMany(tokens)` | gives 1,000 of a stock, once a day for each stock and account |

```bash
# the faucet, with nothing in it (RANDOM_STOCKS=5 makes five random ones as it deploys)
forge script script/market/DeployStockFaucet.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast

# a stock of your own, or a random one when the name and symbol are left out
FAUCET=0x... STOCK_NAME="Test Acme Foods" STOCK_SYMBOL=tACMEc forge script script/market/CreateStock.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
FAUCET=0x... forge script script/market/CreateStock.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
```

**An address like the real token's.** Stocks are made with CREATE2, so a salt can pick the address. `tools/mine-vanity.sh` finds a salt that makes a test stock start and end like its mainnet twin (the real NVDAc is `0xb200…108c`), and `createStockAt` (or `SALT=` on `CreateStock.s.sol`) uses it:

```
tools/mine-vanity.sh $FAUCET "Test NVIDIA" tNVDAc 0xb20000000000000000000078ee7ce2fe4908108c    # 4 digits at the start, 4 at the end
FAUCET=$FAUCET STOCK_NAME="Test NVIDIA" STOCK_SYMBOL=tNVDAc SALT=0x... forge script script/market/CreateStock.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
```

Every extra digit takes 16 times longer. On an 8-core Mac 7 digits took about 6 seconds, so 4 + 4 takes about a minute and a half; 6 + 4 would take days. The salt belongs to the faucet, the name and the symbol: change any of them and it must be mined again.

At most 200 stocks are made, so a list of them stays readable. The randomness is the chain's own, fine for a test token and for nothing else. The next section gives these tokens pools.

## Our own market (test networks only)

The strategies trade in Aerodrome Slipstream pools, which only exist on Base mainnet. To try them end to end on Base Sepolia, every stock gets a pool of its own there:

- `StockPool` is a constant-product pool of one test stock against USDC. It holds real test tokens and its price is what it holds of each, so every trade moves it. It answers like a Slipstream pool (`slot0`, `liquidity`, `observe`, `token0`, `token1`, `factory`, `tickSpacing`), so the vault and the rule modules read it unchanged, and its oracle keeps a running total of its tick, so the vault's check against a sudden move works: a pool that has just moved far is refused until the move has held for the window.
- `StockPoolFactory` makes the pools, one for a pair of tokens and a tick spacing, with the tokens in address order as Uniswap keeps them.
- `StockRouter` swaps like Slipstream's `exactInputSingle`. The fee comes off the input and stays in the pool; what is paid out is what the reserves give for the rest.
- `TestUSDC` is the quote token (6 decimals). The faucet's `ownerMint` and the test USDC's `mint` fund a pool: tokens sent to the pool are its reserves, and `sync` writes its first price into the oracle.

**What is not the same as mainnet.** A pool is full-range: the depth is the square root of what it holds of each token, with no price ranges. Everything is owned by one key, which makes the stocks and the pools and mints the funds.

```bash
# the faucet, a test USDC and the market (the same account for all of them)
forge script script/market/DeployStockFaucet.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
forge create src/testnet/market/TestUSDC.sol:TestUSDC --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
forge script script/market/DeployStockMarket.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
```

Then, in `apps/market-maker`, `pnpm market-create` makes a test stock and a pool for every stock that has a price and funds it, and `pnpm market-keep` trades each pool back to its stock's real price whenever it drifts.

## Deploying

Fill in `.env` first. The commands below are the shape of it, not a tested recipe: check the current network addresses, chain ids and callback proxies on [dev.reactive.network](https://dev.reactive.network) before using real keys, because they have changed between testnets.

```bash
# 1. The callback contract, on the destination chain
forge create src/aerodrome/AerodromeStopLossCallback.sol:AerodromeStopLossCallback --rpc-url base_sepolia --private-key $PRIVATE_KEY \
  --constructor-args <callback proxy on that chain> <router> <pool factory> <stock token> <quote token> <stock decimals> <quote decimals> <max slippage bps>

# 2. The reactive contract, on the Reactive Network, pointing at the first
forge create src/aerodrome/AerodromeStopLossReactive.sol:AerodromeStopLossReactive --rpc-url lasna --private-key $PRIVATE_KEY --value 0.1ether \
  --constructor-args <chain id> <pool> <callback contract from step 1> <stock is token0> <stock decimals> <quote decimals> <stop price>
```

When something does not arrive, `tools/reactive.sh` (above) shows why.

## Adding contracts

Stocks' rules (a portfolio stop, a stop-loss, ask-before-buying) are described in `apps/web/src/lib/rules/spec.ts`. Contracts that enforce them onchain should keep the same meaning: a limit is a fraction, and a stop sells everything and then waits `pause` trading days.
