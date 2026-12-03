# Money

Every sum about money is in this folder, so a wrong number is looked for in one place.

## The rule that matters most

**A holding is worth what it can be sold for, where it is held.** A strategy bought from a wallet holds tokens of our test market, so only that
market's pools price it (`venue-prices.ts`). Never price it with the real token's price on Base, a share price, or a research price: the gap
between two markets shows up as profit that nobody made. A price that can't be read is left out (the holding shows what was paid); it is never
borrowed from another market.

A **share price is not a token price**. One token can stand for several shares (a stock split: `multiplier` in Coinbase's list).

## Where each sum is

| File | What it works out |
| --- | --- |
| `trade.constants.ts` | The words for a trade's side, a wallet's action and a ledger line |
| `venue-prices.ts` | Which price values a holding, and reading the pools |
| `standing.ts` | Value, invested, change and each stock's share |
| `ledger.ts` | Holdings and cash from what happened (the only copy of this sum) |
| `wallet-lines.ts` | The ledger lines of a trade, from the chain's own record of it |
| `swap-quote.ts` | A pool's price, and what a swap gets (the same sum as StockRouter) |
| `price-guard.ts` | Refusing to buy from a pool that is far from the market |
| `price-checks.ts` | What to tell the person when a price shown can't be fully trusted |
| `deposit.ts`, `fee.ts`, `portfolio-value.ts` | How simulated money is spread, fees, a portfolio's total |
| `kept-ledger.ts` | The ledger as the database holds it |

## Checking a number

The chain is the truth. For a wallet's strategy, selling everything now must give about the value shown, less the pool fee and price impact.
`test/features/money/venue-prices.spec.ts` holds the case that once went wrong.
