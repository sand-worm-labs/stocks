# Before real money: the production checklist

Sandworm Stocks trades on Base Sepolia, a test network, against pools of our own. This is what has to be true before it trades real money on
Base. Nothing in the "must change" and "must pass" lists is done yet. Facts and numbers are as measured on 2026-11-30.

## The price rules

These hold on every network.

1. **A holding is worth what it can be sold for, where it is held.** Never value it with another market's price.
2. **No quiet fallbacks.** A price that is missing, cannot be checked or disagrees with a second source is said to be so, and buying stops.
3. **A share is not a token.** One token can stand for several shares (`multiplier` in Coinbase's list: 8 for SNDKc since its 8-for-1 split).
4. **Money moved is not a return.** Deposits and withdrawals never show as profit or loss.
5. **The chain is the record.** A trade is written down only from its receipt.

## Test network and mainnet

| | Test network (now) | Mainnet |
| --- | --- | --- |
| Tokens | Imitations we mint | The real tokenized stocks |
| Where you trade and are valued | Our pools | The real pools on Base |
| Who sets the price | Our market maker, following the real token | The market. There is no market maker |
| Role of the share price | Prices pools for tokens that hardly trade | An independent check on the real pools |

The test network should feel like the real thing: a purchase there should gain and lose what the real token does. It does only while the
market maker runs (`pnpm market-keep` or `pnpm market-run` in `apps/market-maker`).

How close the two are, measured:

- 435 test pools. 63 of those stocks have any real market on Base, 41 one holding at least $10,000, 28 at least $50,000.
- Share price x shares per token was within 3% of the real token for every stock whose real pool holds at least $10,000 (42 at the time).
- With the market maker stopped, only 15 of those 42 test pools were within 1% of the real token, and one (SNDKc) was 88% below.

Differences that remain even with the market maker running: our pools' depths are random, so price impact is not the real one; our pool fee is
0.05% and real fees differ by pool; prices follow with a delay of up to a minute or so, longer for tokens priced from shares.

## Safeguards in place on the test network

| Safeguard | Where |
| --- | --- |
| Wallet strategies valued only at the pools they trade in | `apps/api/src/features/money/venue-prices.ts` |
| Buying refused when a pool is more than 10% from the real market, or can't be checked | `.../money/price-guard.ts` |
| The person is warned: price unavailable, unchecked, more than 3% off, or a sale bringing over 2% less than shown | `.../money/price-checks.ts` |
| Pools follow the real token; left alone when a real market and the shares are more than 10% apart | `apps/market-maker/src/features/market/token-price.ts` |
| Returns ignore money put in or taken out | `apps/web/src/lib/money/history.ts` |

## Must change before mainnet

The trading code does not move to mainnet by changing one setting.

| Area | Today | Needed |
| --- | --- | --- |
| Quotes and prices | Constant-product maths from `reserves()`, which only our pools have | Quotes from Aerodrome Slipstream (its quoter). The real SNDKc pool rejects `reserves()` |
| Value shown | Our pool's price, with a warning when a sale would bring less | The quote for selling what is held |
| Pool fee | Fixed 0.05% (`wallet-lines.ts`, buy screen) | Read per pool. The deepest SNDKc pool's was about 0.033%, and Slipstream fees can change |
| Choosing a pool | One per stock | Routing across several; some are nearly empty |
| Price check | Our pool against the real market | The real pool against an independent source (shares x multiplier, or an oracle). Comparing with the market's own price checks nothing |
| Which stocks can be bought | Any of 435 | Only those with a real market deep enough for the trade size |
| Token list | Read from our test faucet | Coinbase's list, by contract address |
| Trading contract | `StockBasket`, unaudited, calls our router | Reviewed against the real router, tested on a fork, audited |
| Token permission | Unlimited | The amount of each trade |
| Limits | None beyond the strategy's rules | Maximum trade, maximum deposit, and a limit on price impact |
| Slippage and front-running | 0.5% default | Chosen per pool depth; protection against sandwiching considered |
| Network and addresses | Written in code (`TEST_MARKET`, `TRADE_CHAIN`, web constants) | Settings per environment, so test and live cannot mix |
| Public RPC | `sepolia.base.org`, rate limited | A paid provider, with a second one to fall back to |
| Age of market prices | After an idle spell the first request gets the last prices read, however old, and a failed read keeps them | Every price carries its age; one past a short limit counts as unavailable |

## Not yet checked

- Whether the real tokens can be paused, or restrict who may hold or transfer them, including a contract holding them for one transaction.
- Which regions may be offered them, and what the app must show or block.
- What happens to a holding through a stock split or dividend: `multiplier` changes, and the ledger records units and prices paid.

## Must pass before mainnet

On a fork of Base mainnet, which spends nothing:

- [ ] Buy, add, sell part, sell all and close, with wallet balances matching the app after each.
- [ ] The value shown is within the pool fee and price impact of what selling returns.
- [ ] A stock split, a dividend and a paused token.
- [ ] Each price source down in turn: the app says so and does not buy.
- [ ] A nearly empty pool, a missing pool, and a pool pushed far from the real price.
- [ ] A trade that fails, one signed late, and a tab closed before the trade is recorded.

Then, on mainnet:

- [ ] Contract audit finished and its findings fixed.
- [ ] Alerts when shown values and sale quotes drift apart, or when trades fail.
- [ ] A way to stop all buying at once, without stopping selling.
- [ ] A first period with small real amounts, a low deposit limit and every trade reconciled against the chain.
