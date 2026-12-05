# Strategy rules in a vault: Base Sepolia report, 5 December 2026

## Read this first

- All 20 rule types have a place in the vault. 15 the vault checks itself; 5 need price history and depend on a signal.
- On Base Sepolia, 12 of 14 scenarios passed. The other 2 failed on the test harness or the public node, and have not been rerun to completion.
- **These results are for the version that took signals straight from the keeper.** While the tests ran, another working session changed the contracts and keeper so that signals go through the Reactive contract. The changed version is not covered here.
- Nothing was run on the Reactive Network. Nothing is committed. The contracts are not audited. Test money only.

## How each rule is held to

| Rules | Who decides |
|---|---|
| budget, max-per-buy, max-invested, max-weight, min-liquidity, limit-buy | the vault refuses the deposit or buy |
| approval | buys wait for the owner's `approveBuying` |
| stop-loss, take-profit, trailing-stop, portfolio-stop, limit-sell, sell-by | the vault checks the condition, then sells |
| min-hold, schedule | the vault checks the time |
| condition, buy-dip, buy-when, sell-when, sell-on-fall | worked out off chain from price history; the vault enforces the answer but cannot check it |

## Testnet results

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

The harness now waits longer on sends and waits for a new vault to be readable. That fix is untested: the rerun was stopped so it would not collide with the other session, which uses the same wallets and pools.

## Local checks

Run before the signal change, so they need running again on the current tree.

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

1. Settle the signal design, then rerun the contract tests and all 14 scenarios on it.
2. Run the Reactive contract live on Lasna.
3. Restore the KSSc test pool: it was about 3% above its starting price after testing. LYFTc was within 0.2%.
4. Try "Allow buying" in the app.
