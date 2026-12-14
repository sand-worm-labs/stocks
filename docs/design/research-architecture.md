# Research and backtests: how a strategy gets its results

Updated 2026-12-04. Paths are in `apps/api/src` unless they say otherwise.

## Two different things

- **Research** is looking things up. Our agent (`apps/agent`) does it in the strategy's chat when asked: it searches the web, and runs SQL
  or Python where the web isn't enough. Research, company news included, is kept in the strategy's *Research* notebook, one for all
  its stocks.
- **The backtest** is one standard test that fills the Backtest and Report panels. It runs only when the person asks: *Run backtest* at
  the top of the workspace, or the same asked for in the chat (`confirm_rules`). It locks the rules.

Once there are results, the person can ask the agent to test further in Python. That work goes in the backtest notebook and leaves the
report as it was.

## The folder

Each strategy has a folder in Sandworm, named after it, holding up to three notebooks: *Research*, *Backtest* and *Report*. Sandworm has
no folders as such: it is a notebook that holds others, one level deep. Each is made the first time it is needed, and where it is is kept
in `strategy_notebooks` (`features/strategies/notebooks`). An agent asks for one with `open_strategy_notebook` and never makes its own.

- A backtest run gets a new notebook, so it starts on an empty page. Earlier runs stay in the folder, the later ones with their date.
- A strategy from before folders keeps the notebooks it already has.
- If the folder is deleted on Sandworm, a new one is made the next time a notebook is needed in it.
- Nothing fills *Report* yet, beyond what an agent is asked to write there. The report the app shows is still the backtest's.

## The picture

```
Run backtest ─▶ POST /strategies/:id/confirm ─▶ rules locked, strategy "researching"
                    │ one producer fills it (RESEARCH_PRODUCER, features/research/producer.factory.ts):
                    ├─ template   the API builds and runs a notebook on Sandworm, as the person     features/research/sandworm
                    ├─ agent      an outside agent reads the request, builds the notebook, submits  apps/mcp
                    └─ standin    a timed run and a template report, with nothing connected
                    ▼
        completeResearch(ResearchResult)                       features/strategies/lifecycle
          (owner-checked, only while waiting, once, validated, notebook links must lead to Sandworm)
                    ▼
        Backtest and Report panels, and the report as a document   apps/web/src/components/Report
```

Producers differ only in how they get a `ResearchResult` (`features/research/research-result.ts`). Everything after that is shared, so a
better researcher replaces a producer and nothing else. `template` is the default when `SANDWORM_API_URL` is set, `standin` when it isn't.

**Who confirmed matters.** The person and the app's own chat agent start the configured producer. An outside agent connected through the
MCP does the work itself, so nothing is started for it and the strategy waits for its `submit_research`. The app's chat agent is not given
that tool.

## The result is small on purpose

A headline, a summary, a verdict, a few metrics, up to three charts, checks, holdings, tradability, why each stock, sources and the one
notebook where the work can be opened. Every field is bounded because some of it is written by a model.

## The template producer

No model is involved. It:

1. gets daily prices for the plan's stocks and the S&P 500 (SPY), the same days for all, for the period asked (90 days to 10 years,
   3 years when none is), plus the days before it that the rules look back over;
2. builds one notebook in the strategy's folder (`notebooks.ts`), a part for each section of the report;
3. runs it and reads back the lines it prints (`STOCKS_RESULT {json}`);
4. writes the result (`report.ts`): every number comes from the notebook, and the sentences are written from those numbers and from what
   the person asked for. A notebook that prints nothing, or a cell that errors, fails the run.

Each step is reported as it goes (`research.progress`). A run that stops can be tried again, and one with no result after 30 minutes is
stopped. The person's Sandworm login is kept sealed and renewed when it runs out (`features/auth/sandworm`); without it, confirming is
refused before the rules are locked.

**What it tests:** the plan's weights and every rule, day by day in NautilusTrader, with each trade's cost (swap fee and slippage).
A split or a ranking is worked out at each rebalance from the closes up to that day (`method-cells.ts`, the same sums as
`features/playbook`, held together by a test).

**Whether it holds up:** the same stocks in equal parts, the latest 30% of the days on their own, the run again with each setting
nudged, rising, falling and flat stretches, and a bar against luck that rises with the number of runs already made (`honest-cells.ts`).
The notebook prints the numbers; `evidence.ts` rates them *holds up*, *weak* or *can't tell*, and that rating is the verdict.
A ranking by company accounts is given each company's figures with the day each was filed (`features/company`).

**What it says:** a report opens with *Tested with*: each setting and whether the person chose it (`tested-with.ts`). A loss limit is
never assumed. A test under a year is read over the test, not as a yearly rate, and gets no verdict.

**What can be chosen:** the period, the end date, how often it rebalances and the slippage (`test-settings.ts`), on `confirm` for
the first run and `rerun` after it; the loss limit and the most in one stock are rules. `GET /strategies/:id/test-plan` says what a run
would use and why.

**What it doesn't:** the strategy tree, a token drifting from its share, or a pool's depth. Stocks that aren't listed yet are left out and said so.

## The report

The words and rules of the brief are read for what the person cares about, which picks the numbers that lead the report
(`features/research/report-spec.ts`). The same is handed to agents as `report.instructions` with a strategy.

In the workspace, the Backtest panel has how it did on past prices and the Report panel has the verdict, checks, tradability, stock choices
and sources. `/strategies/[id]/report` is all of it as one document: *Download PDF* is the browser's save-as-PDF, and *Share* makes a
signed link, `/share/<token>`, that opens it read-only with no sign-in for 30 days. The link can't be revoked before it ends.

## How to try each

- **Template:** connect Sandworm, create a strategy, press *Run backtest*.
- **Outside agent:** set `RESEARCH_PRODUCER=agent` and restart (`scripts/mcp-test.sh` sets what is needed locally), connect the agent to
  the Stocks MCP, press *Run backtest*, then ask the agent to do the waiting research.
- **Stand-in:** leave `SANDWORM_API_URL` unset.

The template producer has not been tested end to end here with a real Sandworm login.

## Known gaps

- A second run adds no "ready" activity, so no notification says it has finished.
