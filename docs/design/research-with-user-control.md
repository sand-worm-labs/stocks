# Research the person controls

Proposed 2026-12-13. Step 1 of *Order of building* is built; the rest is not. It covers research, the backtest, and how the agent helps someone choose stocks and baskets.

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

The backtest button stays the only way to start a backtest. It opens one card, filled in.

```
Before I test this
  Period       3 years     A longer test tells you more                ▸
  Loss limit   none set    Optional. I'll show the worst fall          ▸
  Compare with S&P 500, and these stocks held equally                  ▸
  Split        Equal       Hard to beat without real forecasting       ▸
  [ Run backtest ]                                  [ All settings ]
```

- **Simple:** read it and press Run. Each suggestion has one line of why.
- **Deep:** *All settings* also gives start and end dates, rebalance, costs, the split method, the comparisons, the unseen period and the pause after a stop.
- **In chat:** "test the last 90 days" fills the card with 90 days, marked **you**.
- **A question only when the answer changes the result** and can't be guessed safely. At most four, using the card in [agent-questions](agent-questions.md) (its step 3, not yet built).
- **A request that proves little is still honoured.** For 90 days: run 90 days, say it shows how the stocks behaved and not whether the plan works, and offer a longer run beside it.
- A recommendation changes nothing until accepted. Money is never suggested.

Settings of the test (period, comparisons) are kept with the backtest run, so changing them makes a new run, not a new strategy version. Rules stay rules.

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
| Gross profit over assets; quality | [Novy-Marx](https://www.ivey.uwo.ca/media/3775548/novy-marx.pdf), [Asness, Frazzini and Pedersen](https://papers.ssrn.com/abstract=2312432) | Can lag for years | Company accounts (**we have none**) |

The research on these uses hundreds of stocks, often long and short. We buy a few, long only. The app says so beside every ranking.

### Limiting losses (trade-offs, never free)

| Method | What to say |
|---|---|
| Stop-loss | Helps only if falls tend to continue; on random prices it lowers return ([Kaminski and Lo](https://dspace.mit.edu/handle/1721.1/114876)) |
| Sell below the trend | Smaller falls, often less return |
| Hold less when volatility is high | Evidence is mixed (Cederburg and others dispute Moreira and Muir), so never the suggestion |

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

## Deep research

The web research stays. For each stock it gains a measured profile from the playbook (momentum, trend, volatility, worst fall, how it moves with the others), computed in the research notebook. The answer keeps three things apart: what was read (with links), what was measured, and what the agent thinks. A research answer ends with what would change the view.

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
- That suggesting stocks isn't advice goes in the terms and conditions, to be written before step 4.
