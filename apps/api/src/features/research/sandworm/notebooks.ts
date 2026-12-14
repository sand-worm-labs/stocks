import type { NotebookCell } from "@/infrastructure/sandworm/sandworm.client";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import type { CompanySnapshot } from "@/features/company/company.types";
import { FOLLOW_EVERY_RULE } from "@/features/research/sandworm/follow-every-rule";
import {
  EQUAL_PARTS,
  buildEqualChart,
  buildHonestChecks,
} from "@/features/research/sandworm/honest-cells";
import { buildScorecardCode } from "@/features/research/sandworm/scorecard-cell";
import type { ScorecardSnapshot } from "@/features/research/scorecard-snapshot";
import {
  REPORT_SECTIONS,
  type SectionId,
  getSectionTitle,
} from "@/features/research/report-outline";

// What a notebook says when it is done: one line of JSON after this marker, printed by a python cell. It is how a notebook hands its
// numbers back to Stocks, so nothing has to be read out of a chart. Whatever builds notebooks for Stocks, this template today and
// Sandworm's own agent later, ends each one with such a line. The notebooks work out the numbers; Stocks only writes the sentences.
export const RESULT_MARKER = "STOCKS_RESULT ";

// The cells of a notebook, and where each part of the report starts in them: the position of the cell that heads it, so that once the cells are
// added, the block of each part is known
export type NotebookPlan = {
  title: string;
  cells: NotebookCell[];
  sections: Partial<Record<SectionId, number>>;
};

// What the notebook says about the strategy beyond the prices: the person's words, the rules, what was left out, and what each pool can take
export type NotebookContext = {
  scorecard?: ScorecardSnapshot;
  idea?: string;
  rules?: string[];
  // What the person should know before reading it, such as what they asked for that isn't on Base
  notes?: string[];
  maxShare?: number;
  stocks?: {
    symbol: string;
    name?: string;
    liquidity: number;
    impact: number;
  }[];
};

// What the notebooks are given: what the strategy holds, what it costs to trade, and the real prices to test it on
export type ResearchInputs = {
  name: string;
  // The share of the money in each stock; what is left is cash
  weights: Record<string, number>;
  // The fraction of the portfolio's high it may fall to before everything is sold, and the trading days it then waits
  stop: number | null;
  pause: number;
  // Every rule of the strategy, which the test follows day by day in NautilusTrader, and the money the rules' amounts are of
  rules?: RuleSpec[];
  budget?: number;
  // Paid on everything bought or sold: the swap fee and an allowance for slippage
  cost: number;
  // Trading days from one rebalance to the next, when no rule says when to buy
  rebalanceDays?: number;
  dates: string[];
  closes: Record<string, number[]>;
  // The closes before the first day tested, which only the rules that look back read
  before?: Record<string, number[]>;
  // What each company had reported and when, for a ranking that reads accounts
  accounts?: Record<string, CompanySnapshot[]>;
  // The period asked for, when the prices reach back that far, so it is named as it was asked and not by its first and last trading day
  periodDays?: number;
  benchmark: string;
  // What each stock gets when they are held in equal parts, and whether the plan is that already
  equalWeight: number;
  plain: boolean;
  // How many variants of the strategy have now been tested, this one among them
  tried: number;
  // The latest days of the period, when they were kept out of the test to be looked at later
  heldBack?: { days: number; from: string };
};

const about = `Made by Sandworm Stocks for this strategy, on real daily prices of the shares each token follows. The test runs in NautilusTrader, a backtesting engine that follows every rule of the plan day by day as a real account would: each order fills on the next day's price and pays the cost of the trade. It does not model a token drifting from its share, or a pool's depth. Past results don't predict future ones.`;

// The test itself, run in NautilusTrader. It reads `DATA` from the cell before it and leaves its working in variables that every cell after it
// uses, so the working is written once and the parts that follow only read from it.
const THE_TEST = `
import json, math
from datetime import date

D = DATA
dates, closes, w = D["dates"], D["closes"], D["weights"]
syms = list(w)
n = len(dates)
EVERY = D.get("rebalanceDays") or 21
# A stretch under a year isn't annualised: three months compounded into a year reads as a promise
is_short = (date.fromisoformat(dates[-1]) - date.fromisoformat(dates[0])).days < 360
span_days = D.get("periodDays") or (date.fromisoformat(dates[-1]) - date.fromisoformat(dates[0])).days

def pct(x, signed=True):
    return f"{x * 100:+.1f}%" if signed else f"{x * 100:.1f}%"

def daily(series):
    return [series[i] / series[i - 1] - 1 for i in range(1, len(series))]

def mean(xs):
    return sum(xs) / len(xs)

def cov(a, b):
    ma, mb = mean(a), mean(b)
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (len(a) - 1)

${FOLLOW_EVERY_RULE}
${EQUAL_PARTS}
# Each stock's share of the money: as asked, or for rules that split or rank, the average of what each rebalance aimed for
W = w
if rules_of("split") or rules_of("pick-top"):
    W = {s: sum(aim[s] for aim in base_run["aimed"]) / len(base_run["aimed"]) for s in syms}
bench = [x / closes[D["benchmark"]][0] for x in closes[D["benchmark"]]]
years = (n - 1) / 252

def cagr(series):
    return (series[-1] / series[0]) ** (1 / years) - 1

def drawdowns(series):
    peak, out = series[0], []
    for x in series:
        peak = max(peak, x)
        out.append(x / peak - 1)
    return out

def every_week(series):
    # Weekly, or further apart on a long test, so a chart's printed line stays short enough to be kept whole
    idx = list(range(0, n, max(5, math.ceil(n / 180))))
    if idx[-1] != n - 1:
        idx.append(n - 1)
    return idx

r_p, r_b = daily(values), daily(bench)
idx = every_week(values)
dd_p, dd_b = drawdowns(values), drawdowns(bench)
drop_p, drop_b = [x * 100 for x in dd_p], [x * 100 for x in dd_b]
print(f"Tested {n} trading days ({dates[0]} to {dates[-1]}) on {len(syms)} stocks. Each 1.00 put in ended at {values[-1]:.2f}; in the S&P 500 it ended at {bench[-1]:.2f}.")
`;

// Each printed STOCKS_RESULT line stays well under the 4,000 characters Sandworm keeps of a cell's output, so a result is never cut off
// mid-way: the numbers are one line, and each chart's series is another, printed by the cell that draws it. The words above them are for the
// person reading the notebook; Stocks reads only the lines.
const THE_ANSWER = `
beta = cov(r_p, r_b) / cov(r_b, r_b)
vol = math.sqrt(cov(r_p, r_p) * 252)
alpha = (mean(r_p) - beta * mean(r_b)) * 252
sharpe = mean(r_p) * 252 / vol if vol else 0.0
last = min(252, n - 1)
month_end = {}
for i, d in enumerate(dates):
    month_end[d[:7]] = i
months = sorted(month_end)
monthly_r = [values[month_end[months[k]]] / values[month_end[months[k - 1]]] - 1 for k in range(1, len(months))]
positive = sum(1 for x in monthly_r if x > 0) / len(monthly_r) if monthly_r else 0.0
rolling = sorted(values[t] / values[t - 252] - 1 for t in range(252, n))

def pick(xs, share):
    return round(xs[min(len(xs) - 1, int(share * len(xs)))], 4)

year = {"bad": pick(rolling, 0.05), "typical": pick(rolling, 0.5), "good": pick(rolling, 0.95)} if rolling else None
bt = {
    "kind": "backtest",
    "years": round(years, 1),
    "from": dates[0],
    "to": dates[-1],
    "cagr": round(cagr(values), 4),
    "benchCagr": round(cagr(bench), 4),
    "sharpe": round(sharpe, 2),
    "beta": round(beta, 2),
    "alpha": round(alpha, 4),
    "recent": {"strategy": round(values[-1] / values[-1 - last] - 1, 4), "bench": round(bench[-1] / bench[-1 - last] - 1, 4)},
    "stops": stops,
    "volatility": round(vol, 4),
    "positiveMonths": round(positive, 3),
    "year": year,
    "isShort": is_short,
    "days": span_days,
    "total": round(values[-1] / values[0] - 1, 4),
    "benchTotal": round(bench[-1] / bench[0] - 1, 4),
}
if is_short:
    edge = bt["total"] - bt["benchTotal"]
    print(f"Over {span_days} days it returned {pct(bt['total'])}; the S&P 500 returned {pct(bt['benchTotal'])}.")
    print(f"That is {'ahead of' if edge >= 0 else 'behind'} the market by {pct(abs(edge), False)}, after trading costs. So short a test shows how the stocks behaved, not whether the plan works.")
else:
    edge = bt["cagr"] - bt["benchCagr"]
    print(f"Over {bt['years']} years it grew {pct(bt['cagr'])} a year; the S&P 500 grew {pct(bt['benchCagr'])} a year.")
    print(f"That is {'ahead of' if edge >= 0 else 'behind'} the market by {pct(abs(edge), False)} a year, after trading costs.")
print("${RESULT_MARKER}" + json.dumps(bt))
`;

const KEY_NUMBERS = `
rows = [
    ("Return a year", pct(bt["cagr"]), "S&P 500 " + pct(bt["benchCagr"])),
    ("Worst fall from a peak", pct(min(dd_p)), "S&P 500 " + pct(min(dd_b))),
    ("Edge over the market a year", pct(bt["cagr"] - bt["benchCagr"]), "what it earned beyond just holding the market"),
    ("Sharpe ratio", f"{bt['sharpe']:.2f}", "return for each unit of ups and downs; higher is better"),
    ("Beta", f"{bt['beta']:.2f}", "1.00 moves with the market; below 1 moves less"),
    ("Months that were up", pct(bt["positiveMonths"], False), ""),
    ("Ups and downs a year", pct(bt["volatility"], False), "volatility"),
]
if bt["year"]:
    rows.append(("A bad / typical / good year", f"{pct(bt['year']['bad'])} / {pct(bt['year']['typical'])} / {pct(bt['year']['good'])}", "the 5th, 50th and 95th of every 12-month stretch"))
rows.append(("The last 12 months", pct(bt["recent"]["strategy"]), "S&P 500 " + pct(bt["recent"]["bench"])))
if is_short:
    rows = [
        ("Return over the test", pct(bt["total"]), "S&P 500 " + pct(bt["benchTotal"])),
        ("Worst fall from a peak", pct(min(dd_p)), "S&P 500 " + pct(min(dd_b))),
        ("Ups and downs, as a yearly rate", pct(bt["volatility"], False), "volatility"),
    ]
for label, value, note in rows:
    print(f"{label:<30}{value:<28}{note}")
`;

const MONTHS_AND_RISK = `
monthly = [(m, values[month_end[m]] / values[month_end[months[k - 1]]] - 1) for k, m in enumerate(months) if k > 0]
worst = min(monthly, key=lambda x: x[1])
r_s = {s: daily(closes[s]) for s in syms}
r_hold = [sum(W[s] * r_s[s][t] for s in syms) for t in range(n - 1)]
var_hold = cov(r_hold, r_hold)
contribution = {s: W[s] * cov(r_s[s], r_hold) / var_hold for s in syms}
rk = {
    "kind": "risk",
    "maxDrawdown": round(min(dd_p), 4),
    "benchMaxDrawdown": round(min(dd_b), 4),
    "worstMonth": {"label": worst[0], "value": round(worst[1], 4)},
    "stops": stops,
    "risk": [{"symbol": s, "weight": round(W[s], 4), "riskShare": round(contribution[s], 4)} for s in syms],
    "alone": [{"symbol": s, "cagr": round((closes[s][-1] / closes[s][0]) ** (1 / years) - 1, 4), "total": round(closes[s][-1] / closes[s][0] - 1, 4), "maxDrawdown": round(min(drawdowns(closes[s])), 4)} for s in syms],
}
print(f"The worst month was {worst[0]}: {pct(worst[1])}.")
print("Where the ups and downs came from (money is how much is in it; risk is its share of the ups and downs):")
for s in syms:
    print(f"  {s:<10} money {W[s] * 100:5.1f}%   risk {contribution[s] * 100:5.1f}%")
print("${RESULT_MARKER}" + json.dumps(rk))
`;

// Draws one chart of two lines and prints their series as one more line, as positions in the price dates so no date is said twice
const CHART = (
  title: string,
  kind: string,
  strategy: string,
  benchmark: string,
  digits: number
) => `
import plotly.graph_objects as go
from sandworm_theme import chart

fig = go.Figure()
fig.add_trace(go.Scatter(x=[dates[i] for i in idx], y=[${strategy}[i] for i in idx], name="This strategy"))
fig.add_trace(go.Scatter(x=[dates[i] for i in idx], y=[${benchmark}[i] for i in idx], name="S&P 500"))
chart(fig, title="${title}", source="Source: Yahoo Finance daily closes, the test above")
print("${RESULT_MARKER}" + json.dumps({"kind": "${kind}", "idx": idx, "strategy": [round(${strategy}[i], ${digits}) for i in idx], "bench": [round(${benchmark}[i], ${digits}) for i in idx]}, separators=(",", ":")))
`;

// Where the test bought and sold, on the growth line
const TRADES = `
import plotly.graph_objects as go
from sandworm_theme import chart

days = lambda buying: sorted({at for at, s, is_buy, usd in fills if is_buy == buying})
fig = go.Figure()
fig.add_trace(go.Scatter(x=[dates[i] for i in idx], y=[values[i] for i in idx], name="This strategy", mode="lines"))
for name, buying in (("Buys", True), ("Sells", False)):
    fig.add_trace(go.Scatter(x=[dates[i] for i in days(buying)], y=[values[i] for i in days(buying)], name=name, mode="markers"))
chart(fig, title=f"When it bought and sold: {len(fills)} fills", source="Source: NautilusTrader fills, Yahoo Finance daily closes")
`;

// The charts of NautilusTrader's own tearsheet. They are given the daily values every other number here comes from: the engine's account
// returns count weekends as trading days and would not agree with them.
const TEARSHEET = `
import pandas as pd
from nautilus_trader.analysis.tearsheet import create_monthly_returns_heatmap, create_returns_distribution, create_rolling_sharpe, create_yearly_returns
from sandworm_theme import chart

returns = pd.Series(r_p, index=pd.to_datetime(dates[1:]))
SOURCE = "Source: NautilusTrader tearsheet charts of the test above"
chart(create_monthly_returns_heatmap(returns, title=""), title=f"Each month, %: {pct(positive, False)} of them were up", source=SOURCE)
chart(create_yearly_returns(returns, title=""), title="Each year's return, %", source=SOURCE)
up = sum(1 for x in r_p if x > 0) / len(r_p)
chart(create_returns_distribution(returns, title=""), title=f"Daily moves, %: {pct(up, False)} of days were up", source=SOURCE)

WINDOW = 126
if len(returns) >= WINDOW:
    chart(create_rolling_sharpe(returns, window=WINDOW, title=""), title="Sharpe ratio over each 6 months", source=SOURCE)
else:
    print(f"Fewer than {WINDOW} trading days were tested, so there is no rolling Sharpe ratio.")
`;

const createPythonCell = (title: string, content: string): NotebookCell => ({
  type: "python",
  title,
  content,
});
const createMarkdownCell = (title: string, content: string): NotebookCell => ({
  type: "markdown",
  title,
  content,
});

const stopOf = (inputs: ResearchInputs) =>
  inputs.stop === null ? "None" : String(inputs.stop);

// The cell that checks the result against what the person asked for, in the plain words the report uses
const buildLimitsCell = (inputs: ResearchInputs, maxShare?: number) =>
  createPythonCell(
    "Against your limits",
    `STOP, MAX_SHARE = ${stopOf(inputs)}, ${maxShare ?? "None"}
if STOP:
    print(f"Your loss limit is {STOP * 100:.0f}% below the portfolio's high. The worst fall in the test was {pct(min(dd_p))}, and the stop sold everything {stops} time(s).")
else:
    print(f"No loss limit was set. The worst fall in the test was {pct(min(dd_p))}.")
biggest = max(W, key=W.get)
if MAX_SHARE:
    print(f"Your cap is {MAX_SHARE * 100:.0f}% in one stock. The biggest holding is {biggest} at {W[biggest] * 100:.1f}% of the money.")
else:
    print(f"The biggest holding is {biggest} at {W[biggest] * 100:.1f}% of the money.")`
  );

const buildPoolsCell = (stocks: NonNullable<NotebookContext["stocks"]>) =>
  createPythonCell(
    "Pools and price impact",
    `POOLS = json.loads(r'''${JSON.stringify(stocks)}''')
print(f"{'Stock':<10}{'Pool size (USD)':>18}{'This order, as a share of the pool':>38}")
for p in POOLS:
    print(f"{p['symbol']:<10}{p['liquidity']:>18,.0f}{p['impact'] * 100:>37.2f}%")`
  );

const ownCell = createPythonCell(
  "Each stock on its own",
  `own_return, own_title = ("total", "Its own return") if is_short else ("cagr", "Its own return a year")
print(f"{'Stock':<10}{'Money in it':>14}{own_title:>24}{'Its own worst fall':>22}")
for a in rk["alone"]:
    print(f"{a['symbol']:<10}{W[a['symbol']] * 100:>13.1f}%{pct(a[own_return]):>24}{pct(a['maxDrawdown']):>22}")`
);

// The real daily closes of the shares each token follows (Yahoo Finance), the S&P 500 as SPY, and the plan's weights, as the first cell of a
// notebook that tests the plan. Everything after it reads `DATA`.
export function buildPricesCell(inputs: ResearchInputs): NotebookCell {
  const data = JSON.stringify({
    dates: inputs.dates,
    closes: inputs.closes,
    before: inputs.before ?? {},
    accounts: inputs.accounts,
    periodDays: inputs.periodDays,
    weights: inputs.weights,
    stop: inputs.stop,
    pause: inputs.pause,
    rules: inputs.rules ?? [],
    budget: inputs.budget,
    cost: inputs.cost,
    rebalanceDays: inputs.rebalanceDays,
    benchmark: inputs.benchmark,
    equalWeight: inputs.equalWeight,
    plain: inputs.plain,
    tried: inputs.tried,
    heldBack: inputs.heldBack,
  });
  return {
    type: "python",
    title: "Prices and plan",
    content: `# Real daily closes of the shares each token follows (Yahoo Finance), the S&P 500 as SPY, and the plan's weights\nimport json\nDATA = json.loads(r'''${data}''')\nprint(len(DATA["dates"]), "days,", len(DATA["closes"]), "price series, from", DATA["dates"][0], "to", DATA["dates"][-1])`,
  };
}

const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

// The cell a person starts at: what this is, what was asked, what is tested, and the parts that follow, which are the parts of the report
function startHere(inputs: ResearchInputs, context: NotebookContext) {
  const held = Object.entries(inputs.weights)
    .map(([symbol, weight]) => `${symbol} ${formatPercent(weight)}`)
    .join(", ");
  const parts = REPORT_SECTIONS.map(
    ({ id, title, reads }) => `- **${getSectionTitle(id)}**: ${reads || title}`
  ).join("\n");
  const notes = (context.notes ?? []).map(note => `> ${note}`).join("\n");

  return [
    `# ${inputs.name}`,
    "This notebook is the working behind the Sandworm Stocks report for this strategy. Every number in the report is printed here, and you can run the notebook again to check it.",
    context.idea ? `**Your idea:** “${context.idea}”` : "",
    context.rules?.length
      ? `**Your rules:**\n${context.rules.map(rule => `- ${rule}`).join("\n")}`
      : "",
    `**What is tested:** ${held}. What is left over is cash.`,
    notes,
    `## What is in it\nThe numbered parts match the numbered parts of the report, in the same order. Each has a heading, then a cell that prints its numbers.\n${parts}`,
    "**To read it:** run the cells from the top. The lines that start with `STOCKS_RESULT` are what the report is made from; the words printed above them are for you.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

// The notebook of one strategy's research: one notebook, laid out as the report is, so the report reads as a summary of it and each part of the
// report has its block here. Every part is given the same real prices and holds the same test, so a number in one can be checked in another.
export function buildResearchNotebook(
  inputs: ResearchInputs,
  context: NotebookContext = {}
): NotebookPlan {
  const cells: NotebookCell[] = [
    createMarkdownCell("Start here", startHere(inputs, context)),
    buildPricesCell(inputs),
    createPythonCell("The test", THE_TEST),
  ];
  const sections: NotebookPlan["sections"] = {};
  // Each part starts with its heading, which is the block a link from the report goes to
  const addPart = (id: SectionId, ...body: NotebookCell[]) => {
    sections[id] = cells.length;
    const { reads } = REPORT_SECTIONS.find(section => section.id === id) ?? {
      reads: "",
    };
    cells.push(
      createMarkdownCell(
        getSectionTitle(id),
        `## ${getSectionTitle(id)}\n${reads}`
      ),
      ...body
    );
  };

  addPart("answer", createPythonCell("The answer", THE_ANSWER));
  addPart("numbers", createPythonCell("Key numbers", KEY_NUMBERS));
  addPart(
    "growth",
    createPythonCell(
      "Growth of 1 USDC",
      CHART(
        "Growth of 1 USDC: this strategy vs the S&P 500",
        "growth",
        "values",
        "bench",
        3
      )
    ),
    createPythonCell("Buys and sells", TRADES),
    createPythonCell("Against equal parts", buildEqualChart(RESULT_MARKER))
  );
  addPart(
    "checks",
    buildLimitsCell(inputs, context.maxShare),
    createPythonCell("Does it hold up", buildHonestChecks(RESULT_MARKER))
  );
  addPart(
    "drawdown",
    createPythonCell(
      "Drop from the high",
      CHART(
        "Drop from the highest value, % (strategy vs S&P 500)",
        "drawdown",
        "drop_p",
        "drop_b",
        2
      )
    )
  );
  addPart(
    "risk",
    createPythonCell("Worst month and risk", MONTHS_AND_RISK),
    createPythonCell("NautilusTrader tearsheet", TEARSHEET)
  );
  addPart(
    "buyable",
    ...(context.stocks?.length
      ? [buildPoolsCell(context.stocks)]
      : [
          createMarkdownCell(
            "Pools",
            "How deep each pool is was not available for this run."
          ),
        ])
  );
  addPart(
    "stocks",
    ownCell,
    ...(context.scorecard
      ? [
          createPythonCell(
            "The scorecard",
            buildScorecardCode(context.scorecard)
          ),
        ]
      : [])
  );
  addPart(
    "sources",
    createMarkdownCell(
      "How the test works",
      `${about}\n\n**Prices:** daily closes from Yahoo Finance, from ${inputs.dates[0]} to ${inputs.dates.at(-1)}; the S&P 500 is ${inputs.benchmark}.\n\n**How it is checked:** the same plan is run again with settings nudged, set against the same stocks in equal parts, read over the latest part of the period on its own and in rising and falling markets, and its lead is set against what luck would give after this many tries.\n\n**What it can't tell you:** nothing here says what will happen next. The stocks on offer were picked knowing how they have done, so their past flatters them.`
    )
  );

  return { title: `${inputs.name} · Backtest`, cells, sections };
}
