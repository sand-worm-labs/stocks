import { SWAP_FEE_RATE } from "@/features/strategies/trading/trade.constants";
import { shareOf } from "@/features/research/prices";
import {
  type KpiId,
  type Priority,
  rankKpis,
} from "@/features/research/report-spec";
import {
  describePeriod,
  STANDARD_REBALANCE_DAYS,
} from "@/features/research/test-settings";
import type { TestedRow } from "@/features/research/tested-with";
import type { ResearchResult } from "@/features/research/research-result";
import {
  rateEvidence,
  verdictOf,
  type EvidenceLine,
} from "@/features/research/evidence";
import type { ScorecardSnapshot } from "@/features/research/scorecard-snapshot";

// What the notebooks print. Each is a line of numbers; nothing in them is a sentence.
export type Backtest = {
  kind: "backtest";
  years: number;
  from: string;
  to: string;
  cagr: number;
  benchCagr: number;
  sharpe: number;
  beta: number;
  alpha: number;
  recent: { strategy: number; bench: number };
  stops: number;
  volatility?: number;
  positiveMonths?: number;
  year?: { bad: number; typical: number; good: number } | null;
  // A test under a year, whose numbers are read over the whole test and not as a yearly rate
  isShort?: boolean;
  days?: number;
  total?: number;
  benchTotal?: number;
};

export type Risk = {
  kind: "risk";
  maxDrawdown: number;
  benchMaxDrawdown: number;
  worstMonth: { label: string; value: number };
  stops: number;
  risk: { symbol: string; weight: number; riskShare: number }[];
  alone?: {
    symbol: string;
    cagr: number;
    total?: number;
    maxDrawdown: number;
  }[];
};

// A chart's two lines, as positions in the price dates
export type Series = {
  kind: string;
  idx: number[];
  strategy: number[];
  bench: number[];
};

export type Findings = {
  backtest: Backtest;
  risk: Risk;
  growth: Series;
  drawdown: Series;
  // The comparison with the same stocks in equal parts, on the growth line's days, and what the checks found. Missing on a run made by
  // anything but the template, or with nothing to compare.
  equal?: { values: number[] };
  evidence?: EvidenceLine;
};

// What Stocks knows that the notebooks don't: where they are, what the person asked for, and what each token is
export type ReportContext = {
  notebook: { title: string; url: string };
  dates: string[];
  // The loss limit the person set, as a fraction. Missing when they set none, and then the report says so.
  panic?: number;
  testedWith?: TestedRow[];
  scorecard?: ScorecardSnapshot;
  hasSchedule?: boolean;
  // True when rules split or rank the stocks, so how much is in each changed as the test went
  hasMethod?: boolean;
  // What the person chose for this run; each missing is the standard one
  rebalanceDays?: number;
  slippage?: number;
  // True when the test was asked to end in the past, so its last year is not the last 12 months
  isPastPeriod?: boolean;
  maxShare?: number;
  priorities: Priority[];
  skipped: string[];
  stocks: {
    symbol: string;
    name?: string;
    liquidity: number;
    impact: number;
  }[];
  prices: string;
  asOf: string;
};

// What a trade costs beyond the swap fee: a share of the price lost to moving it
export const SLIPPAGE = 0.001;
// How much a year better than the market has to be before it counts as better
const MATERIAL_GAP = 0.01;
// The pool a token should have to be worth buying, as the person asked for in most briefs
const THIN_POOL = 100_000;

const formatChange = (fraction: number, digits = 1) =>
  `${fraction >= 0 ? "+" : "−"}${Math.abs(fraction * 100).toFixed(digits)}%`;
const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;
const formatDollars = (amount: number) =>
  amount >= 1_000_000
    ? `$${(amount / 1_000_000).toFixed(1)}M`
    : `$${Math.round(amount / 1000)}K`;
const asSeries = (dates: string[], { idx }: Series, values: number[]) =>
  idx.map((at, i) => ({ label: dates[at] ?? "", value: values[i] ?? 0 }));

type Metric = ResearchResult["metrics"][number];
type Verdict = NonNullable<ResearchResult["verdict"]>;
type Check = ResearchResult["checks"][number];

// What a test under a year made, over the test itself
const totalsOf = ({ total = 0, benchTotal = 0, days = 0 }: Backtest) => ({
  total,
  benchTotal,
  period: describePeriod(days),
});

// The tiles of a short test: nothing annualised, and none of the numbers that need a year or more to mean anything
function buildShortTiles({
  backtest,
  risk,
}: Findings): Partial<Record<KpiId, Metric>> {
  const { total, benchTotal } = totalsOf(backtest);
  const points = (total - benchTotal) * 100;
  return {
    cagr: {
      label: "Return",
      value: formatChange(total),
      note: `S&P 500 ${formatChange(benchTotal)}`,
      help: "How much it grew or shrank over the whole test, after trading costs.",
    },
    maxDrawdown: {
      label: "Worst drop",
      value: formatChange(risk.maxDrawdown),
      note: `S&P 500 ${formatChange(risk.benchMaxDrawdown)}`,
      help: "The deepest fall from a high point to the next low during the test.",
    },
    edge: {
      label: "Against the S&P 500",
      value: `${points >= 0 ? "+" : "−"}${Math.abs(points).toFixed(1)} pts`,
      note: "over the test",
      help: "How many percentage points it made above or below simply holding the S&P 500 over the same days.",
    },
  };
}

// Each number a report can lead with, as the tile and the words behind its (i). A number the notebooks didn't print isn't offered, so a
// report never shows a tile with nothing in it.
// The last year of a test is "the last 12 months" only when the test runs up to today
const nameLastYear = (isPastPeriod?: boolean) =>
  isPastPeriod ? "Its last 12 months" : "Last 12 months";

function buildTiles(
  { backtest, risk }: Findings,
  isPastPeriod?: boolean
): Partial<Record<KpiId, Metric>> {
  const {
    cagr,
    benchCagr,
    sharpe,
    beta,
    recent,
    volatility,
    positiveMonths,
    year,
  } = backtest;
  const points = (cagr - benchCagr) * 100;

  return {
    cagr: {
      label: "Return a year",
      value: formatChange(cagr),
      note: `S&P 500 ${formatChange(benchCagr)}`,
      help: "How much it grew each year on average, after trading costs. At 10% a year, 100 USDC becomes about 110 after one year and about 133 after three.",
    },
    maxDrawdown: {
      label: "Worst drop",
      value: formatChange(risk.maxDrawdown),
      note: `S&P 500 ${formatChange(risk.benchMaxDrawdown)}`,
      help: "The deepest fall from a high point to the next low. Someone who bought at the peak would have seen their money drop by this much before it recovered. It's the number to check against what you could live with.",
    },
    edge: {
      label: "Against the S&P 500",
      value: `${points >= 0 ? "+" : "−"}${Math.abs(points).toFixed(1)} pts`,
      note: "a year",
      help: "How many percentage points a year it earned above (or below) simply holding the S&P 500, the 500 biggest US companies. Positive means the strategy did better than doing nothing clever.",
    },
    sharpe: {
      label: "Sharpe ratio",
      value: sharpe.toFixed(2),
      note: "return per unit of risk",
      help: "How much return you got for the ups and downs you had to sit through. Higher is a smoother ride for the same return. Around 1 is good; under 0.5 means a rough ride for what it paid.",
    },
    beta: {
      label: "Beta",
      value: `${beta.toFixed(2)}×`,
      note: "1.00 = moves like the market",
      help: "How strongly it follows the market. 1.0 moves with the S&P 500; 1.5 swings half as much again in both directions; under 1 is calmer. A high beta means much of the return is just market risk.",
    },
    ...(year && {
      badYear: {
        label: "A bad year",
        value: formatChange(year.bad, 0),
        note: "1 year in 20 was worse",
        help: `Looking at every 12-month stretch in the test, this is roughly the 5th-worst out of 100. A typical stretch was ${formatChange(year.typical, 0)} and a good one ${formatChange(year.good, 0)}. History, not a forecast.`,
      },
    }),
    ...(positiveMonths !== undefined && {
      positiveMonths: {
        label: "Months in profit",
        value: formatPercent(positiveMonths),
        note: "of all months",
        help: "How often a month ended higher than the one before. A strategy can win most months and still have a big loss now and then, so read it with the worst drop.",
      },
    }),
    ...(volatility !== undefined && {
      volatility: {
        label: "Ups and downs",
        value: `${(volatility * 100).toFixed(0)}% a year`,
        note: "how much it swings",
        help: "How far the value typically swings around its average in a year. At 20%, a normal year moves about 20% up or down. Higher means a bumpier ride.",
      },
    }),
    recent: {
      label: nameLastYear(isPastPeriod),
      value: formatChange(recent.strategy, 0),
      note: `S&P 500 ${formatChange(recent.bench, 0)}`,
      help: "How it did over the most recent year of the test. Recent results matter, but one year is a small sample, so don't read too much into a single good or bad one.",
    },
  };
}

// How it did against the market and against their limit, in a word or a few
function judge(
  backtest: Backtest,
  { panic, isWithinLimit }: { panic?: number; isWithinLimit: boolean }
): Verdict {
  if (backtest.isShort)
    return { tone: "warn", label: "Too short a test to judge" };

  const margin = backtest.cagr - backtest.benchCagr;
  if (Math.abs(margin) < MATERIAL_GAP)
    return { tone: "warn", label: "No clear edge over the S&P 500" };
  if (margin < 0) return { tone: "bad", label: "Behind the S&P 500" };
  if (!isWithinLimit)
    return { tone: "warn", label: "Ahead, but past your limit" };
  if (backtest.beta > 1.3)
    return { tone: "warn", label: "Ahead, mostly by taking more market risk" };
  const limit = panic === undefined ? "" : ", within your limit";
  return { tone: "good", label: `Ahead of the S&P 500${limit}` };
}

// The worst fall, against their limit when they set one and against the market's when they didn't
function checkFall(risk: Risk, panic?: number): Check {
  const fell = `Worst fall from a peak was ${formatChange(risk.maxDrawdown)}`;
  const market = `The S&P 500's was ${formatChange(risk.benchMaxDrawdown)}.`;
  if (panic === undefined)
    return {
      tone: risk.maxDrawdown >= risk.benchMaxDrawdown ? "good" : "warn",
      text: `${fell}. You set no loss limit. ${market}`,
    };

  const isWithin = Math.abs(risk.maxDrawdown) <= panic;
  return {
    tone: isWithin ? "good" : "bad",
    text: `${fell}, ${isWithin ? "inside" : "past"} the −${Math.round(panic * 100)}% loss limit you set. ${market}`,
  };
}

// A year or more of prices: against the market a year, the last twelve months and how much was the market's own movement
function checkLongRun(
  backtest: Backtest,
  fall: Check,
  isPastPeriod?: boolean,
  isMarketSaid?: boolean
): Check[] {
  const margin = backtest.cagr - backtest.benchCagr;
  const ahead = margin >= MATERIAL_GAP;
  const matched = Math.abs(margin) < MATERIAL_GAP;
  const market: Check = {
    tone: ahead ? "good" : "warn",
    text: `${ahead ? "Beat" : matched ? "About the same as" : "Behind"} just holding the S&P 500 after costs: ${formatChange(backtest.cagr)} a year vs ${formatChange(backtest.benchCagr)}.`,
  };
  return [
    // The evidence says this one already, when there is evidence
    ...(isMarketSaid ? [] : [market]),
    fall,
    {
      tone: backtest.recent.strategy >= backtest.recent.bench ? "good" : "warn",
      text: `${isPastPeriod ? "Over the last 12 months of the test" : "Over the last 12 months"}: ${formatChange(backtest.recent.strategy, 0)} vs ${formatChange(backtest.recent.bench, 0)} for the S&P 500.`,
    },
    {
      tone: backtest.beta > 1.3 ? "warn" : "good",
      text: `Beta ${backtest.beta.toFixed(2)}: it moved ${backtest.beta.toFixed(2)}× as much as the market. What it earned beyond that (alpha) is about ${formatChange(backtest.alpha, 0)} a year.`,
    },
  ];
}

function checkShortRun(backtest: Backtest, fall: Check): Check[] {
  const { total, benchTotal, period } = totalsOf(backtest);
  return [
    {
      tone: "warn",
      text: `This test is ${period} long. It shows how these stocks behaved, not whether the plan works. A longer test says more.`,
    },
    {
      tone: total >= benchTotal ? "good" : "warn",
      text: `Over those ${period}, after costs: ${formatChange(total)} vs ${formatChange(benchTotal)} for the S&P 500.`,
    },
    fall,
  ];
}

const describeOwnReturn = (
  { cagr, total = 0 }: { cagr: number; total?: number },
  { isShort }: Backtest
) =>
  isShort
    ? `${formatChange(total)} over the test`
    : `${formatChange(cagr)} a year over the test`;

// What the test did, in a paragraph
function summarize(
  backtest: Backtest,
  {
    panic,
    hasSchedule,
    hasMethod,
    rebalanceDays = STANDARD_REBALANCE_DAYS,
    slippage = SLIPPAGE,
  }: Pick<
    ReportContext,
    "panic" | "hasSchedule" | "hasMethod" | "rebalanceDays" | "slippage"
  >,
  isAgainstEqualParts: boolean
) {
  const when = hasSchedule
    ? "bought on your schedule"
    : `looked at again every ${rebalanceDays} trading days`;
  const cost = Number(((SWAP_FEE_RATE + slippage) * 100).toFixed(2));
  const stop = panic === undefined ? "" : " and your loss limit";
  const weights = hasMethod
    ? "its split and ranking worked out at each rebalance from the prices up to then"
    : "its weights";
  const compared = isAgainstEqualParts
    ? "It is set against the S&P 500 (SPY) and the same stocks in equal parts."
    : "The S&P 500 (SPY) is the comparison.";
  const held = hasMethod
    ? " The money shown in each stock is its average over the test."
    : "";
  return `A backtest of this strategy's plan on daily prices from ${backtest.from} to ${backtest.to}: ${weights}, ${when}, ${cost}% paid on every trade${stop}. ${compared}${held} It doesn't model a token drifting from its share, and past results don't predict future ones.`;
}

function headlineOf(backtest: Backtest, risk: Risk) {
  const drop = `with a worst drop of ${formatChange(risk.maxDrawdown, 0)}`;
  if (!backtest.isShort)
    return `Over ${backtest.years} years of real prices it made ${formatChange(backtest.cagr)} a year, ${drop}`;
  const { total, period } = totalsOf(backtest);
  return `Over ${period} of real prices it made ${formatChange(total)}, ${drop}`;
}

// The marks without the figures behind them, which the notebook shows
const toReportScorecard = ({ asOf, stocks }: ScorecardSnapshot) => ({
  asOf,
  stocks: stocks.map(({ symbol, name, scorecard }) => ({
    symbol,
    name,
    ...scorecard,
  })),
});

// The report, from what the notebooks found. Every number comes from a notebook's printed line; the sentences are written here from those
// numbers and from what the person asked for, so each claim can be checked against the notebook it came from.
export function toResult(
  findings: Findings,
  context: ReportContext
): ResearchResult {
  const { backtest, risk, growth, drawdown, equal } = findings;
  const {
    notebook,
    dates,
    panic,
    testedWith = [],
    scorecard,
    hasSchedule,
    hasMethod,
    rebalanceDays,
    slippage,
    isPastPeriod,
    maxShare,
    priorities,
    skipped,
    stocks,
    prices,
    asOf,
  } = context;

  const isWithinLimit =
    panic === undefined || Math.abs(risk.maxDrawdown) <= panic;
  const byRisk = risk.risk.toSorted(
    (first, second) => second.riskShare - first.riskShare
  );
  const top = byRisk.slice(0, 2);
  const topRisk = top.reduce((sum, { riskShare }) => sum + riskShare, 0);
  const topWeight = top.reduce((sum, { weight }) => sum + weight, 0);

  const evidence =
    findings.evidence &&
    rateEvidence(findings.evidence, {
      ...backtest,
      maxDrawdown: risk.maxDrawdown,
    });
  const verdict = evidence
    ? verdictOf(evidence)
    : judge(backtest, { panic, isWithinLimit });
  const fall = checkFall(risk, panic);
  const checks: ResearchResult["checks"] = [
    ...(backtest.isShort
      ? checkShortRun(backtest, fall)
      : checkLongRun(backtest, fall, isPastPeriod, Boolean(evidence))),
    {
      tone: topRisk > topWeight + 0.15 ? "warn" : "good",
      text: `${top.map(({ symbol }) => symbol).join(" and ")} carry ${formatPercent(topRisk)} of the risk with ${formatPercent(topWeight)} of the money.`,
    },
  ];
  if (backtest.stops > 0)
    checks.push({
      tone: "warn",
      text: `The portfolio stop fired ${backtest.stops} ${backtest.stops === 1 ? "time" : "times"}: everything was sold, and the strategy waited before buying again.`,
    });
  if (skipped.length > 0)
    checks.push({
      tone: "warn",
      text: `${skipped.join(", ")} ${skipped.length === 1 ? "is" : "are"} not listed yet, so there is no price history to test. ${skipped.length === 1 ? "Its" : "Their"} share of the plan was left out of the test and counted as cash, so the real result would differ.`,
    });
  if (maxShare)
    checks.push({
      tone: "good",
      text: `No stock was held above ${formatPercent(maxShare)} of the money when the test started or rebalanced.`,
    });

  const available = backtest.isShort
    ? buildShortTiles(findings)
    : buildTiles(findings, isPastPeriod);
  const metrics = rankKpis(priorities)
    .flatMap(id => (available[id] ? [available[id]] : []))
    .slice(0, 4);

  const thinnest = stocks.toSorted(
    (first, second) => first.liquidity - second.liquidity
  )[0];
  const biggestMove = Math.max(0, ...stocks.map(({ impact }) => impact));
  const tradability: ResearchResult["tradability"] = thinnest
    ? {
        stocks: stocks.map(({ symbol, liquidity, impact }) => ({
          symbol,
          liquidity,
          impact,
        })),
        text:
          thinnest.liquidity >= THIN_POOL
            ? `All ${stocks.length} have pools of ${formatDollars(thinnest.liquidity)} or more on Base, and your biggest order would move a price by about ${(biggestMove * 100).toFixed(2)}%. The ${(SWAP_FEE_RATE * 100).toFixed(1)}% swap fee applies to each trade.`
            : `${thinnest.symbol}'s pool is only ${formatDollars(thinnest.liquidity)}, which is thin: a large order could move its price.`,
      }
    : undefined;

  const alone = new Map((risk.alone ?? []).map(one => [one.symbol, one]));
  const selection = stocks.map(({ symbol, name }) => {
    const own = alone.get(shareOf(symbol));
    return {
      symbol,
      ...(name && { name }),
      text: own
        ? `Picked from your idea. On its own it returned ${describeOwnReturn(own, backtest)}, with a worst fall of ${formatChange(own.maxDrawdown, 0)}. That shows how it behaved, not that it will do well.`
        : "Picked from your idea. It has no price history here, so it isn't part of the test.",
    };
  });

  return {
    headline: headlineOf(backtest, risk),
    summary: summarize(
      backtest,
      { panic, hasSchedule, hasMethod, rebalanceDays, slippage },
      Boolean(equal)
    ),
    verdict,
    evidence,
    metrics,
    charts: [
      {
        title: "Growth of 1 USDC",
        kind: "growth",
        format: "multiple",
        series: [
          {
            name: "This strategy",
            points: asSeries(dates, growth, growth.strategy),
          },
          { name: "S&P 500", points: asSeries(dates, growth, growth.bench) },
          ...(equal
            ? [
                {
                  name: "Same stocks, equal parts",
                  points: asSeries(dates, growth, equal.values),
                },
              ]
            : []),
        ],
      },
      {
        title: "Fall from the highest value",
        kind: "drop",
        format: "percent",
        series: [
          {
            name: "This strategy",
            points: asSeries(dates, drawdown, drawdown.strategy),
          },
          {
            name: "S&P 500",
            points: asSeries(dates, drawdown, drawdown.bench),
          },
        ],
        ...(panic !== undefined && {
          mark: {
            label: `Your loss limit −${Math.round(panic * 100)}%`,
            value: -panic * 100,
          },
        }),
      },
    ],
    checks,
    holdings: byRisk.map(({ symbol, weight, riskShare }) => ({
      symbol,
      weight,
      riskShare: Math.max(0, Math.min(1, riskShare)),
    })),
    steps: [
      { label: "Read the idea" },
      { label: "Get prices" },
      { label: "Backtest", url: notebook.url },
      { label: "Risk check", url: notebook.url },
      { label: "Results" },
    ],
    ...(backtest.year && { yearRange: backtest.year }),
    testedWith,
    ...(scorecard && { scorecard: toReportScorecard(scorecard) }),
    tradability,
    selection,
    sources: [
      {
        name: "Yahoo Finance",
        title: `Daily closing prices to ${asOf}`,
        url: "https://finance.yahoo.com",
        note: "the shares each token follows, and the S&P 500 (SPY)",
      },
      {
        name: "Sandworm",
        title: "The backtest and risk notebook",
        url: notebook.url,
        note: "every number can be re-run",
      },
      {
        name: "base.org",
        title: "Token pools and liquidity on Base",
        url: "https://base.org",
        note: "what can be bought, and how deeply",
      },
    ],
    notes: [],
    notebook,
    dataNote: prices,
    isExample: false,
  };
}
