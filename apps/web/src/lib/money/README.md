# Money (web)

Every sum about money that the pages work out is in this folder. The API has its own copy of the rules in `apps/api/src/features/money`, and
decides what is traded and recorded; this one only draws.

## The rule that matters most

**A holding is worth what it can be sold for, where it is held.** A strategy bought from a wallet is priced by the test market's pools
(`poolPrices`, sent by the API with the record), never by the real token's price on Base: the gap between two markets shows up as profit that
nobody made. So `markToMarket` (live market prices) leaves a wallet strategy alone.

**Money put in or taken out is not a return.** Charts and percentages go through `returnsOf`.

## Where each sum is

| File | What it works out |
| --- | --- |
| `valuation.ts` | What each holding is worth |
| `performance.ts` | Invested, profit, return, worst dip |
| `history.ts` | Value over time, and returns that ignore money moved |
| `ledger.ts` | Holdings and cash from what happened |
| `buy.ts`, `sell.ts`, `deposit.ts`, `fee.ts` | Estimates for the made-up and simulated strategies |
| `review.ts` | The orders and costs the buy review shows |
