# Strategy rules in a vault: Base Sepolia report, 5 December 2026

## Read this first

- All 20 rule types have a place in the vault. 15 the vault checks itself; 5 need price history and depend on a signal.
- **Buying on a date, buying at a price and selling at a price all work on Base Sepolia**, on the current contracts, made the way the app makes them.
- **One fault found:** calling `invest()` with the wallet's own gas estimate can succeed and buy nothing. Not fixed.
- The wider 14-scenario run was on an earlier version (signals straight from the keeper). 12 passed. Its two failures, the schedule and the limit sell, are covered by the later run.
- The contracts are not audited. Test money only.

## Date and price: the current contracts

Each vault was planned by the app's own code, made through the deployed vault maker, and funded with 10 test USDC. A separate test wallet owned the vaults and called `invest()` or `runRules()` itself, so the keeper was not part of this run.

| What was checked | Seen on chain | Contract |
|---|---|---|
| Buys on its date (yearly, 5 December, which was that day) | bought 0.2462 IOTc, no USDC left | `0x4F3486a47111413D664078e62Ad151a7b20B0098` |
| Waits before its date (6 December) | bought nothing, kept 10 USDC, refused with `NotATradingDay` | `0xFa49D3ECc1da04264aC1402e33D6618A3682558c` |
| Waits while the price is above the limit (41) | at 42.22 bought nothing, refused with `OverLimitPrice` | `0xa76b4126fD51CF2BD98293bF9F14710e94eA4D95` |
| Buys once the price is under the limit | at 40.60 bought 0.2461 IOTc, paying 40.63 each | same |
| Keeps the stock under the sell price (52.05) | `runRules()` sold nothing | `0x3fe9707FeC444Cf20Ed5a56E9e800eAAc309De3b` |
| Sells over the sell price | at 53.07 sold all, 10.59 USDC in the vault | same |

Prices were moved with real swaps and moved back: IOTc and VPGc ended within 0.04% of where they started. The test money was then returned to the wallet that funded it. A date is New York time, and market holidays are not known about. "Every year on 5 December" would buy again next year if money were waiting.

### The fault: `invest()` can do nothing and still succeed

`invest()` and `runRules()` carry on past a buy or sale that fails, including one that runs out of gas. A wallet's gas estimate only has to make the outer call succeed. On one such call (`0xd8a3915513198fa28f564687cbaa758f8b290944ada9d8b2feb912e1a44e75d9`) the limit was 742,157, 712,092 was used, nothing was bought and the transaction reported success. The same call with 3,000,000 bought.

- **Not affected:** the keeper, which calls `buy` and `exitStock` directly, and so gets a real error.
- **Affected:** an owner calling `invest()` or `runRules()` by hand, or the app if it adds such a button. Give those calls a generous fixed gas limit.
- **The Reactive callback** has a fixed limit, so a vault with many stocks may do only part of the work in one call and the rest on a later one.
- **A fix** would make the vault refuse to start a step without enough gas for it. It changes the contract's code, so the vault maker would have to be deployed again; worth doing with the next such deployment.

## How each rule is held to

| Rules | Who decides |
|---|---|
| budget, max-per-buy, max-invested, max-weight, min-liquidity, limit-buy | the vault refuses the deposit or buy |
| approval | buys wait for the owner's `approveBuying` |
| stop-loss, take-profit, trailing-stop, portfolio-stop, limit-sell, sell-by | the vault checks the condition, then sells |
| min-hold, schedule | the vault checks the time |
| condition, buy-dip, buy-when, sell-when, sell-on-fall | worked out off chain from price history; the vault enforces the answer but cannot check it |

## Testnet results, earlier version

Each scenario used real transactions and the real keeper, against a stand-in for the API that fed it the price history.

| Scenario | Result | Contract |
|---|---|---|
| Test ETH and USDC for two wallets | passed | |
| Per-buy cap, approval, limit price, buy-when, invested cap | passed | `0x39e8286df0ec1bb071b089258ced22691f647752` |
| Schedule | **failed** (1) | `0x3207d62f5fa9042385c99feb05de1f37d982994b` |
| Stop-loss and take-profit | passed | `0x87714ed509685717786f151d3852d4b6c6e06c6d` |
| Trailing stop and minimum hold | passed | `0x67ba628bd8406b1c94afd9da31bf80a7ea90d964` |
| Limit sell | **failed** (2) | `0x93ffdb636f3b5a97c1c865ac9be5a68f340fc518` |
| Sell by | passed (3) | `0x7ea2d45ff180e41b0533547df93ccb2c3b826542` |
| Sell when, sell on a fall | passed | `0xaf61417b995dbb78a38fd057df8c340092f1cc4e`, `0x9d146136072d6172ab8710bd5546f2633e82c7de` |
| Portfolio stop | passed | `0x304c610fd2e21fd36073052fca75d1c4234ed5cc` |
| Investing in someone else's published fund | passed (4) | `0x0991b79a52b67e050549660d98f23a60e3b2b805` |
| Private basket | passed (4) | `0xD00332afA96671FD108304EED02cE7C3E7418De5` |
| ETFs: equal, by liquidity, custom 70/30 | passed (4) | `0xB9E20EF85a1A9665D778824ef0b14318d1345951`, `0xe584586aF084060b60Ecd808246442eB97f8604c`, `0xdA80d62C9F8c5759372bD562233371Ae88c5E94A` |
| A basket held inside a private vault | passed (4, 5) | `0xf6f303115906f85b71cc51ca71b7317b7fa1d016` |
| Vault left ready for a Reactive test (setup only) | passed (4) | `0x8f02c1c14ada6a40ad2694826f1d18fc8a4f6a13` |

1. The test could not read the vault just after deploying it. Read later, it said today (Saturday) was a buying day and the next-day vault said it was not. Buying and waiting on the day were **not** observed on testnet.
2. The sale checks passed; the public node then timed out while the test was restoring the pool's price.
3. The rule is a date. The test gave the contract a moment a few minutes ahead instead.
4. The keeper's code was being edited during this part of the run.
5. It works because the test made a pool for the basket token. The app does not make such pools or offer a basket as a vault stock.

The harness now waits longer on sends and waits for a new vault to be readable. That fix has not had a run of its own.

## Local checks

Rechecked on the committed code (commit `52a73b8c5`): the vault contract tests run for rules, calendar and vault (34 passed), and the API invest tests (39 passed, 6 database tests skipped).

The table below is from before the signal change, so those counts describe the earlier tree.

| Check | Result |
|---|---|
| Contract tests | 366 passed |
| API tests with a database | all passed but one (below); typecheck passed |
| Web | 893 tests, typecheck, lint passed |
| MCP | 110 tests passed |
| Market maker | 54 tests, typecheck passed |

- The failing test is `wallet.spec.ts`, "asks before buying a stock that has no pool on Base". It belongs to an earlier uncommitted trading change, not to the vault work.
- Some database suites time out when run all at once on a busy machine; they pass one at a time.
- The API has no ESLint config file, so it was not linted.
- `forge fmt --check` reported small differences in `StrategyVault.sol` and `TradingCalendar.t.sol`.

## Also changed

- The web app has an "Allow buying" button for a vault that asks first, and the API reports the amount waiting. Unit-tested only, not tried on chain or in a browser.
- A type error in `test-market.ts` that stopped test suites from loading is fixed.

## Limits worth knowing

- For the 5 signal rules the owner trusts whoever posts the signal. It can open or close a buy, and start a sale only where the strategy has a sell rule.
- The test pools keep only their last two price readings, so the vault's guard against a sudden price move is much weaker there than on a real pool. These runs do not prove that guard.
- Max-per-buy applies to each deposit. A published fund cannot ask before buying, and says it leaves that rule out. A stock sold out by a rule is not bought again.
- The running API needs rebuilding and restarting before the app uses any of this; the database migration runs on start.

## Left to do

1. Fix the gas fault above with the next contract deployment.
2. Rerun the full scenario list once the current changes in the other working sessions settle. Signals through the Reactive contract were tested in a separate session and are not covered here.
3. Try "Allow buying" in the app.
