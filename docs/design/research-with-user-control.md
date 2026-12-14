# Research the person controls

Proposed 2026-12-13. All five steps of *Order of building* are built (the fifth on 2026-12-14). It covers research, the backtest, and how the agent helps someone choose stocks and baskets.

## The problem

The first tester to run a backtest reported two things. Both were in the code, as it stood before step 1.

| What they saw | Why |
|---|---|
| Asked for 90 days, the agent agreed, the report used 3 years | `confirm_rules` takes only a strategy id. There is no period to pass, so the agent agreed to something it couldn't do. `DEFAULT_YEARS = 3` (`strategy-engine.service.ts`) |
| "The −20% you said you'd panic at", which they never said | Not the model. `DEFAULT_PANIC = 0.2` (`template-producer.ts`) fills an empty limit, and `report.ts` words it as theirs |

Also found while reading:

- Prices can only be asked for in whole years, and fewer than 200 days is refused, so 90 days is impossible today.
- A rule that reads back N days (a 200-day average) has no history before the test starts, so it can't act for the first N days.
- The only comparison is the S&P 500. Holding the same stocks in equal parts, the fairest one, is missing.
- The whole history is used once. Nothing is held back to check that a result survives on days it wasn't chosen on.
- The stocks are picked today and tested on their past, and the report doesn't say what that does to the result.
- A 21-day rebalance, the 63-day pause after a stop and 0.1% slippage are all chosen for the person, and none can be changed.

## The goal, and what we say

The goal is an agent that helps people choose stocks and baskets better, and so raises their chance of profit. That is what we build towards, not something we tell anyone: neither the agent nor the app says or implies that it brings profit. No method can promise it.

- Most US stocks have done worse than Treasury bills over their lives; a few make the market's gain ([Bessembinder](https://wpcarey.asu.edu/department-finance/faculty-research/do-stocks-outperform-treasury-bills)).
- Published edges shrink, by about half after publication ([McLean and Pontiff](https://Www.Gwern.net/doc/economics/2016-mclean.pdf)).
- Households that trade more earn less, mostly through costs ([Barber and Odean](https://faculty.haas.berkeley.edu/odean/Papers%20current%20versions/Individual_Investor_Performance_Final.pdf)).
- A recent preprint found LLM trading agents earned what their market exposure earned, with no skill on top, and two runs of one model differed by 5 points ([rta-bench-1](https://arxiv.org/html/2611.19530), not peer reviewed).

So the way there is to help people avoid known mistakes, control how much they can lose, and say how strong the evidence is.

## The rule

**The model proposes and explains. Code computes and checks. The person decides.**

1. Every setting that changes a number is a named field the server accepts. No field, no promise: the agent says it can't.
2. Every field records who chose it: **you**, **suggested** (and accepted) or **standard**.
3. "You said" is written only for **you**. No loss limit set means the report says none was set.
4. Every number comes from a notebook. The model never calculates, ranks or scores.
5. A report opens with *Tested with*: each setting, its value, who chose it, and anything asked for that couldn't be done.

Rule 3 and the list in rule 5 are enforced by code and tests, not by instructions to the model.

## One card, two depths

The backtest button stays the only way to start a backtest. It opens one card, filled in, both for the first test and for running it again.

```
Before I test this
  Period       3 years     A longer test covers more kinds of market
  Loss limit   none set    Optional. These stocks fell 34% at their worst
  [ Run backtest ]                                  [ All settings ]
```

- **Simple:** read it and press Run. Each setting has one line of why, written by code (`test-plan.ts`).
- **Deep:** *All settings* also takes any number of days, an end date, how often to rebalance, slippage, the most in one stock and the wait after the loss limit.
- **Also on the card:** the split, how many stocks to hold and by what (under *All settings*, beside their measures), and whether to keep the latest part unseen.
- **In chat:** "test the last 90 days" puts 90 days on the confirm card. `get_test_plan` gives the agent the same reasons the card shows.
- **A question only when the answer changes the result** and can't be guessed safely. At most four, using the card in [agent-questions](agent-questions.md) (its step 3, not yet built).
- **A request that proves little is still honoured.** For 90 days: run 90 days, say it shows how the stocks behaved and not whether the plan works, and offer a longer run beside it.
- A recommendation changes nothing until accepted. Money is never suggested.

Settings of the test are kept with the backtest run, so changing them makes a new run, not a new strategy version (`POST /strategies/:id/rerun`). Rules stay rules: a loss limit or a cap changed on the card is saved as a rule and confirmed, as a new version. A rerun that stops can be set aside to keep the earlier result.

## The playbook

The agent may only suggest methods from a list kept in the API. Each entry holds what it does, its evidence, **when it fails**, its settings, the data it needs and who it suits. The model chooses and explains; code runs it.

### Splitting the money (start here)

Risk is easier to forecast than return, so this is the most dependable help.

| Method | Why | When it fails |
|---|---|---|
| Equal parts (standard) | Optimised weights rarely beat it out of sample (DeMiguel, Garlappi and Uppal, 2009) | A very volatile stock dominates the risk. With real forecasting skill, optimising can do better ([CFA Institute](https://rpc.cfainstitute.org/research/financial-analysts-journal/2019/ip-in-defense-of-portfolio-optimization)) |
| Less in what swings more (inverse volatility) | Evens out where risk comes from | Volatility jumps without warning |
| Cap per stock, and a warning when stocks move together | Ten chip stocks are close to one bet | Lowers concentration, not market risk |

### Ranking stocks (a description, not a forecast)

| Measure | Evidence | When it fails | Data |
|---|---|---|---|
| 12-month return, skipping the last month (momentum) | Long record ([Jegadeesh and Titman](https://www.nber.org/system/files/working_papers/w7159/w7159.pdf)) | Sharp crashes after market falls ([Daniel and Moskowitz](https://www.nber.org/system/files/working_papers/w20439/w20439.pdf)), and again in [2026](https://indexes.morningstar.com/insights/perspective/blt863fcc07f2931f5f/momentum-investors-are-winning-but-not-by-betting-on-quality) | Prices |
| Above or below its own trend | Strong in [futures](https://papers.ssrn.com/abstract=2089463), disputed since, weaker support for single stocks | Whipsaws in a sideways market | Prices |
| Volatility and worst fall | Says how rough it has been | Calm can end | Prices |
| Gross profit over assets; quality | [Novy-Marx](https://www.ivey.uwo.ca/media/3775548/novy-marx.pdf), [Asness, Frazzini and Pedersen](https://papers.ssrn.com/abstract=2312432) | Can lag for years | SEC filings |

The research on these uses hundreds of stocks, often long and short. We buy a few, long only. The app says so beside every ranking.

### Limiting losses (trade-offs, never free)

| Method | What to say |
|---|---|
| Stop-loss | Helps only if falls tend to continue; on random prices it lowers return ([Kaminski and Lo](https://dspace.mit.edu/handle/1721.1/114876)) |
| Sell below the trend | Smaller falls, often less return |
| Hold less when volatility is high | Evidence is mixed (Cederburg and others dispute Moreira and Muir), so never the suggestion |

**As built** (`apps/api/src/features/playbook`): equal parts, less in what swings more, the cap per stock, the three rankings (12-month return, trend, calmest) and the stop-loss. Selling below the trend, holding less when volatility is high, are not built. A split and a ranking are rules (`split`, `pick-top`), one of each, redone at each rebalance. A vault buys in equal parts, so it refuses both. The wallet card in chat lists them as rules the strategy follows and works out no trades for them.

## Company accounts and warnings

**Accounts** (`apps/api/src/features/company`) come from the SEC's filings, free and dated. Two rankings read them: *quality* (a year's gross profit for each dollar of assets) and *value* (a year's earnings for each dollar of price).

- A day reads only what had been filed before it, so a test can't see a figure early or a later restatement of it.
- Figures over 200 days old are not used. A company with none is never picked; with too few to choose by, the plan isn't bought or tested.
- Banks report no gross profit, so quality leaves them out. Companies that don't report to the SEC in US dollars have no accounts here.

**Warnings** point at something to read.

- *Filings:* bankruptcy, a cyber attack, early repayment of a debt, a delisting notice or unreliable statements (serious, 180 days); a write-down, a change of auditor or of a director or officer (notable, 30 days). Fixed lists decide these.
- *News:* this month's headlines, filed under what they say happened (hack, legal, recall, leadership, results, downgrade, layoffs, contract, partnership, launch, buyback, upgrade). Trouble is listed as a warning, the most serious kind first; the rest as good news.
- Whatever wasn't read is said to be unread.

**To switch them on,** set `SEC_CONTACT_EMAIL` and `CURRENTS_API_KEY` in the API's settings. `NEWSDATA_API_KEY` and `OPENROUTER_API_KEY` are optional.

## Company news

`apps/api/src/features/news`. Searched once, saved in the database and shared by everyone, so the free allowances last.

- A company is searched only when someone looks at it, at most every 6 hours. The saved answer is given at once and refreshed behind it; only a first look waits.
- Sources, in turn: the company's own newsroom feed where it has one (no limit); then Currents (250 a day), NewsData.io (200 a day, if keyed) and GDELT (free, often refuses). A source that is spent or down is skipped.
- Headlines are dropped after 30 days, as the sources give no right to keep them. Kept for good: company, kind of news and day (`company_events`), so whether such news moved prices can be tested later.
- A small model (`HEADLINE_MODEL`, by default `anthropic/claude-haiku-5.5`) says what kind each headline is. Its answer can only be one of the listed kinds. Without a key, word lists decide, less well.
- Law firms' adverts for clients are dropped.

Licences looked at (2026-12-14): X is paid per read and bans scraping; Finnhub, Alpha Vantage, GNews, Mediastack and NewsAPI.org free plans are not for commercial use. Currents' free plan allows it with credit and a link, not rewriting articles, so only headlines are shown. NewsData.io's terms on commercial use were unclear and want confirming. GDELT allows it with citation.

## The scorecard

`apps/api/src/features/scorecard`. Each stock out of 100, worked out by code, never by a model.

| Part | From | Counts by default |
|---|---|---|
| Price | 12-month return, distance from the 200-day average, swings | Once |
| Business | Gross profit for assets, growth of sales and earnings, what it owes | Once |
| Value | Earnings for price | Once |
| Insiders | A director or officer buying on the market in 90 days (SEC Form 4). Selling is not counted against | Once |
| News | Good against bad headlines this month | Off |

- Each figure runs from 0 to 100 on a fixed scale: its ends are what the lowest and highest tenth of 99 stocks offered here showed on 2026-12-14. So a mark doesn't change with the list it is shown in, and a test gives the same marks as the app.
- A person chooses what counts: not at all, once or twice.
- A ranking by the scorecard (`pick-top` by `score`) is tested on price, business and value as known on each date. Insiders and news can't be read back far enough, so they are never in a test.
- The report keeps the marks of the day it was run; the notebook shows the sums.

**Nothing shows yet that the scorecard or any news in it predicts a price.** The research behind the parts is on portfolios of hundreds of stocks. Disclosed wrongdoing has been followed by falls ([survey of 111 studies](https://ies.fsv.cuni.cz/sites/default/files/uploads/files/wp_2020_40_de_batz_kocenda.pdf)), but much of a fall has happened by the time news spreads, which is why news starts switched off.

## Testing that can say "no"

| Check | What it catches |
|---|---|
| Against the S&P 500 **and** the same stocks in equal parts, after costs | A rule that adds nothing |
| The last 30% of days kept unseen while choosing | Fitting the past |
| Each setting nudged up and down | A result that rests on one lucky number |
| Rising, falling and flat periods shown apart | A plan that only worked in one market |
| Every variant tried is counted, and the bar rises with the count ([deflated Sharpe ratio](https://papers.ssrn.com/abstract=2460551)) | Trying until something looks good |
| Warm-up history loaded before the test starts | Rules that sit idle at the start |
| A ranking is redone at each date from earlier prices only | Picking with hindsight |

The verdict becomes **evidence**: *holds up*, *weak* or *can't tell*, each with the checks behind it. It is never a chance of profit. Stocks offered on Base today are a list made with hindsight, and the report says so.

**As built** (`sandworm/honest-cells.ts`, `evidence.ts`):

- *More than luck* is a simpler bar than the deflated Sharpe ratio: the t-statistic of the daily lead has to clear the 5% level divided by the number of variants tried.
- Under two years of trading days is always *can't tell*.
- *Weak* when it fails against the S&P 500, against equal parts, over the latest part, or in the nudged runs. *Holds up* only when every check could be made and passed, so a plan that is already equal parts, or one with a period kept unseen, is never rated above *can't tell*.
- Only a run the app makes itself is rated. An outside agent's result has no rating.

## Deep research

The web research stays. For each stock it gains a measured profile from the playbook (momentum, trend, volatility, worst fall, how it moves with the others), worked out by the API (`GET /markets/measures`, the `measure_stocks` tool). The answer keeps three things apart: what was read (with links), what was measured, and what the agent thinks. A research answer ends with what would change the view.

## Where it goes

| App | Change |
|---|---|
| `apps/api` | `features/research`: the settings with who chose each, the playbook, the checks, the notebook cells. One migration, for the settings on a run |
| `apps/agent` | Tools to read and propose settings. No second agent |
| `apps/mcp` | The same as tools, listed in `parity.ts` |
| `apps/web` | The card, *Tested with* and *evidence* |

## Order of building

Each step ships on its own and is checked with you before the next.

1. **Stop saying what wasn't said.** No invented loss limit. Period from the request to the report, down to 90 days, with warm-up. *Tested with* in the report. The agent can't confirm a setting no tool took.
2. **The card,** with suggestions and reasons, simple and deep.
3. **Honest testing:** the equal-parts comparison, unseen period, nudges, variant count, evidence.
4. **The playbook on prices:** splits and rankings, for one stock and for a basket.
5. **Company accounts,** then quality and value. SEC EDGAR is free and dates each filing, which avoids using figures before they were public.

## Decided (2026-12-13)

- With no loss limit given, the test runs without one and offers to add it.
- The verdict becomes the evidence rating: *holds up*, *weak* or *can't tell* (step 3).
- That suggesting stocks isn't advice goes in the terms and conditions, to be written before step 4 ships to people.
