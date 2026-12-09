# Strategy rules in a vault: Base Sepolia test report

Run on 5 December 2026, against the vault contracts deployed on Base Sepolia. The contracts are not audited, and only test money was used.

## Summary

- All 20 rule types have a place in the vault. The vault checks 15 of them itself. The other 5 need price history, so they depend on a
  signal worked out off chain.
- Buying on a date, buying at a price and selling at a price all work on Base Sepolia, on the current contracts, with vaults made the
  way the app makes them.
- **One fault is open:** `invest()` called with the wallet's own gas estimate can succeed and buy nothing (below).
- A wider run of 14 scenarios, on an earlier version where signals came straight from the keeper, passed 12. Its two failures, the
  schedule and the limit sell, are covered by the run on the current contracts.

## Date and price rules, on the current contracts

Each vault was planned by the app's own code, made through the deployed vault maker and funded with 10 test USDC. A separate test wallet
owned the vaults and called `invest()` or `runRules()` itself, so the keeper took no part.

| What was checked | Seen on chain | Vault |
| --- | --- | --- |
| Buys on its date (yearly, 5 December, the day of the run) | bought 0.2462 IOTc, no USDC left | `0x4F3486a47111413D664078e62Ad151a7b20B0098` |
| Waits before its date (6 December) | bought nothing, kept 10 USDC, refused with `NotATradingDay` | `0xFa49D3ECc1da04264aC1402e33D6618A3682558c` |
| Waits while the price is above the limit (41) | at 42.22 bought nothing, refused with `OverLimitPrice` | `0xa76b4126fD51CF2BD98293bF9F14710e94eA4D95` |
| Buys once the price is under the limit | at 40.60 bought 0.2461 IOTc, paying 40.63 each | same |
| Keeps the stock under the sell price (52.05) | `runRules()` sold nothing | `0x3fe9707FeC444Cf20Ed5a56E9e800eAAc309De3b` |
| Sells over the sell price | at 53.07 sold all, 10.59 USDC in the vault | same |

Prices were moved with real swaps and moved back afterwards: IOTc and VPGc ended within 0.04% of where they started. The test money was
returned to the wallet that funded it.

Dates are New York time, and the vault doesn't know market holidays. A rule of "every year on 5 December" buys again the next year if
there is money waiting.

## Open fault: `invest()` can do nothing and still succeed

`invest()` and `runRules()` carry on past a buy or sale that fails, including one that runs out of gas. A wallet's gas estimate only has
to make the outer call succeed. On one such call (`0xd8a3915513198fa28f564687cbaa758f8b290944ada9d8b2feb912e1a44e75d9`) the limit was
742,157 and 712,092 was used: nothing was bought, and the transaction reported success. The same call with a limit of 3,000,000 bought.

| | |
| --- | --- |
| Not affected | The keeper. It calls `buy` and `exitStock` directly, so it gets a real error |
| Affected | An owner calling `invest()` or `runRules()` by hand, and the app if it adds a button for either. Give those calls a generous fixed gas limit |
| The Reactive callback | Has a fixed gas limit, so a vault with many stocks may do part of the work in one call and the rest in a later one |
| The fix | The vault refuses to start a step without enough gas for it. This changes the contract, so the vault maker has to be deployed again. Do it with the next deployment |

## Who enforces each rule

| Rules | Who decides |
| --- | --- |
| budget, max-per-buy, max-invested, max-weight, min-liquidity, limit-buy | The vault refuses the deposit or the buy |
| approval | Buys wait for the owner's `approveBuying` |
| stop-loss, take-profit, trailing-stop, portfolio-stop, limit-sell, sell-by | The vault checks the condition, then sells |
| min-hold, schedule | The vault checks the time |
| condition, buy-dip, buy-when, sell-when, sell-on-fall | Worked out off chain from price history. The vault enforces the answer but can't check it |

## Earlier run: 14 scenarios

On the earlier version, with real transactions and the real keeper, and a stand-in for the API feeding it the price history.

| Scenario | Result | Contract |
| --- | --- | --- |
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

1. The test couldn't read the vault just after deploying it. Read later, the vault said that day (a Saturday) was a buying day, and the
   next-day vault said it was not. Buying and waiting on the day were not seen on testnet in this run.
2. The sale checks passed. The public node then timed out while the test was putting the pool's price back.
3. The rule is a date. The test gave the contract a moment a few minutes ahead instead.
4. The keeper's code was being changed while this part ran.
5. It works only because the test made a pool for the basket token. The app doesn't make such pools or offer a basket as a vault stock.

The test harness now waits longer on sends, and waits for a new vault to be readable. That change hasn't had a run of its own yet.

## Local checks

At commit `52a73b8c5`: the vault contract tests for rules, calendar and vault passed (34), and so did the API's invest tests (39 passed,
6 database tests skipped).

Before the signal change, on the earlier tree:

| Check | Result |
| --- | --- |
| Contracts | 366 tests passed |
| API, with a database | all passed but one; typecheck passed |
| Web | 893 tests, typecheck and lint passed |
| MCP | 110 tests passed |
| Market maker | 54 tests and typecheck passed |

- The one API failure was in `wallet.spec.ts` ("asks before buying a stock that has no pool on Base"), from a trading change unrelated to
  the vaults.
- Some database suites time out when they all run at once on a busy machine. They pass one at a time.
- The API has no ESLint config, so it wasn't linted.
- `forge fmt --check` reported small differences in `StrategyVault.sol` and `TradingCalendar.t.sol`.

## Limits

- For the 5 signal rules, the owner trusts whoever posts the signal. A signal can open or close a buy, and can start a sale only where the
  strategy has a sell rule.
- The test pools keep only their last two price readings, so the vault's guard against a sudden price move is much weaker on them than it
  would be on a real pool. These runs don't prove that guard.
- Max-per-buy applies to each deposit.
- A published fund can't ask before buying, and says that it leaves that rule out.
- A stock that a rule sold is not bought again.

## Left to do

1. Fix the gas fault with the next deployment of the vault contracts.
2. Run the full scenario list again on the current contracts. Signals through the Reactive contract were tested separately and aren't
   covered here.
3. Try "Allow buying" for a vault that asks first, in the app and on chain. So far it is only unit-tested.
