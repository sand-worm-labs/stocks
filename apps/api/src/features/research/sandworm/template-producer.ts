import { SWAP_FEE_RATE } from "@/features/strategies/trading/trade.constants";
import { BENCHMARK, getDailyPrices, shareOf } from "@/features/research/prices";
import {
  takeSnapshot,
  type ScorecardSnapshot,
  type ScoreStocks,
} from "@/features/research/scorecard-snapshot";
import { findPriorities } from "@/features/research/report-spec";
import { STANDARD_PAUSE_DAYS } from "@/features/research/test-plan";
import {
  STANDARD_PERIOD_DAYS,
  STANDARD_REBALANCE_DAYS,
} from "@/features/research/test-settings";
import {
  cutToPeriod,
  lookbackOf,
  yearsToFetch,
  type TestWindow,
} from "@/features/research/test-window";
import { canRank, hasMethod, needsAccounts } from "@/features/playbook/shares";
import {
  NO_PAST,
  readEach,
  type ReadAccounts,
} from "@/features/playbook/read-shares";
import type { EvidenceLine } from "@/features/research/evidence";
import { listSymbols } from "@/features/strategies/language/evaluate";
import type { Order } from "@/features/research/types/report.types";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { LATEST_SHARE } from "./honest-cells";
import { describeRun } from "@/features/research/tested-with";
import type { Producer } from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { AgentStep } from "@/features/research/types/agent-step.types";
import type { Stock } from "@/features/market/types/market.types";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import {
  createSandwormClient,
  type RunCell,
  type SandwormClient,
  SandwormError,
} from "@/infrastructure/sandworm/sandworm.client";
import {
  type NotebookContext,
  type NotebookPlan,
  buildResearchNotebook,
  RESULT_MARKER,
} from "./notebooks";
import type { SectionId } from "@/features/research/report-outline";
import { describeRule } from "@/features/strategies/rules/spec";
import {
  type Backtest,
  type Findings,
  type Risk,
  type Series,
  SLIPPAGE,
  toResult,
} from "./report";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

export type Printed = { kind: string } & Record<string, unknown>;

// What the notebooks printed after the marker, one object per line that has it
export function readPrinted(cells: RunCell[]): Printed[] {
  return cells
    .flatMap(({ outputs = [] }) => outputs)
    .filter(({ type }) => type === "stdout")
    .flatMap(({ text = "" }) => text.split("\n"))
    .filter(line => line.startsWith(RESULT_MARKER))
    .flatMap(line => {
      try {
        return [JSON.parse(line.slice(RESULT_MARKER.length)) as Printed];
      } catch {
        return [];
      }
    });
}

// What the strategy asked for, read from its rules: how far it may fall before everything is sold, and the most in one stock
export function readLimits({ rules }: Pick<StrategyRecord, "rules">) {
  const stop = rules.find(rule => rule.type === RULE_TYPE.portfolioStop);
  const max = rules.find(rule => rule.type === RULE_TYPE.maxWeight);
  return {
    stop: stop?.limit ?? null,
    pause: stop?.pause ?? STANDARD_PAUSE_DAYS,
    maxShare: max?.limit,
  };
}

// What each stock is given of the money before the test starts. Rules that split or rank are worked out by the test itself, date by date, so
// it starts from all the stocks in equal parts: what was ordered today was chosen with prices the test must not have seen.
function planned(record: StrategyRecord, budget: number): Order[] {
  const orders = record.orders ?? [];
  if (!hasMethod(record.rules)) return orders;
  const symbols = listSymbols(record.strategy.root);
  const spend = budget / symbols.length;
  return symbols.map(symbol => ({
    symbol,
    spend,
    receive: 0,
    impact: orders.find(order => order.symbol === symbol)?.impact ?? 0,
  }));
}

// Whether the plan holds its stocks in equal parts and leaves them there: no rule that changes what is bought, sold or held, and no cap
// small enough to bite. Its test is then the equal-parts test, and only the market is left to set it against.
function isEqualParts(rules: RuleSpec[], equalWeight: number) {
  const idle: RuleSpec["type"][] = [
    RULE_TYPE.budget,
    RULE_TYPE.minLiquidity,
    RULE_TYPE.approval,
    RULE_TYPE.schedule,
  ];
  return rules.every(rule => {
    if (rule.type === RULE_TYPE.maxWeight) return rule.limit >= equalWeight;
    return idle.includes(rule.type);
  });
}

// The window without its latest share of days, and which days those were
function withoutLatest(window: TestWindow, share: number) {
  const kept = Math.floor(window.dates.length * (1 - share));
  const closes = Object.fromEntries(
    Object.entries(window.closes).map(([ticker, series]) => [
      ticker,
      series.slice(0, kept),
    ])
  );
  return {
    dates: window.dates.slice(0, kept),
    closes,
    heldBack: {
      days: window.dates.length - kept,
      from: window.dates[kept] ?? "",
    },
  };
}

// What each company had reported, for a plan that ranks by it. Refused when there are too few to choose by: the test would hold every stock
// and read as though the ranking had been followed.
async function readRankedAccounts(
  rules: RuleSpec[],
  closes: Record<string, number[]>,
  day: string,
  readAccounts: ReadAccounts
) {
  if (!needsAccounts(rules)) return undefined;
  const tickers = Object.keys(closes).filter(ticker => ticker !== BENCHMARK);
  const accounts = await readEach(tickers, readAccounts);
  if (!canRank(tickers, rules, { closes, accounts, day }))
    throw new SandwormError(
      "The company accounts this ranking reads can't be had for enough of these stocks, so it can't be tested. Remove the ranking or pick a price one"
    );
  return accounts;
}

// What the notebooks are given for a strategy: the plan's weights, and real prices for the stocks that have them. A stock that isn't listed
// yet (a pre-IPO token) has no share price history, and a ticker that looks like it may be some other company's, so it is left out and said
// so, its share counting as cash.
export async function buildInputs(
  record: StrategyRecord,
  getPrices: typeof getDailyPrices,
  market: Stock[] = [],
  // How many variants of this strategy have been tested, this one among them
  tried = 1,
  readAccounts: ReadAccounts = NO_PAST.accounts
) {
  const ordered = record.orders ?? [];
  const orderedTotal = ordered.reduce((sum, { spend }) => sum + spend, 0);
  if (!ordered.length || !orderedTotal)
    throw new SandwormError("This strategy has no stocks to test");
  const budget = record.budget || orderedTotal;

  const orders = planned(record, budget);
  const unlisted = new Set(
    market.filter(({ preIpo }) => preIpo).map(({ symbol }) => symbol)
  );
  const skipped = orders
    .filter(({ symbol }) => unlisted.has(symbol))
    .map(({ symbol }) => symbol);
  const tested = orders.filter(({ symbol }) => !unlisted.has(symbol));
  if (!tested.length)
    throw new SandwormError(
      "None of this strategy's stocks are listed yet, so there are no prices to test it on"
    );

  // The rules as the notebook follows them, each ticker in them as the share it follows, and those shares priced too
  const named: string[] = [];
  const rules = JSON.parse(JSON.stringify(record.rules), (key, value) =>
    key === "symbol" ? (named.push(shareOf(value)), shareOf(value)) : value
  );
  const settings = record.research?.settings;
  const periodDays = settings?.periodDays ?? STANDARD_PERIOD_DAYS;
  const lookback = lookbackOf(record.rules);
  const endDate = settings?.endDate;
  const slippage = settings?.slippage ?? SLIPPAGE;
  const rebalanceDays = settings?.rebalanceDays ?? STANDARD_REBALANCE_DAYS;
  const prices = await getPrices(
    [...new Set([...tested.map(({ symbol }) => shareOf(symbol)), ...named])],
    yearsToFetch(periodDays, lookback, endDate)
  );
  const window = cutToPeriod(prices, periodDays, lookback, endDate);
  const { before, warmUpDays, isShortOfPeriod } = window;
  // Days asked to be kept unseen never reach the notebook, so nothing about them can be read from it
  const { dates, closes, heldBack } = settings?.holdBack
    ? withoutLatest(window, LATEST_SHARE)
    : { ...window, heldBack: undefined };
  if (dates.length < 2)
    throw new SandwormError(
      "These stocks have no prices that far back. Pick a later end date"
    );
  const testedCloses = Object.fromEntries(
    tested.map(({ symbol }) => [shareOf(symbol), closes[shareOf(symbol)] ?? []])
  );
  const accounts = await readRankedAccounts(
    record.rules,
    testedCloses,
    dates.at(-1) ?? "",
    readAccounts
  );
  const weights = Object.fromEntries(
    tested.map(({ symbol, spend }) => [shareOf(symbol), spend / budget])
  );
  const equalWeight = 1 / orders.length;
  const { stop, pause, maxShare } = readLimits(record);
  const isPlain = isEqualParts(record.rules, equalWeight);
  return {
    inputs: {
      name: record.name,
      weights,
      stop,
      pause,
      rules,
      budget,
      cost: SWAP_FEE_RATE + slippage,
      rebalanceDays,
      dates,
      closes,
      before,
      accounts,
      periodDays: isShortOfPeriod || heldBack ? undefined : periodDays,
      benchmark: BENCHMARK,
      equalWeight,
      plain: isPlain,
      tried,
      heldBack,
    },
    // Only a limit they set: with none, the report says there is none
    panic: stop ?? undefined,
    testedWith: describeRun(record.rules, settings, {
      from: dates[0] ?? "",
      to: dates.at(-1) ?? "",
      isShortOfPeriod,
      lookback,
      warmUpDays,
      defaultPause: STANDARD_PAUSE_DAYS,
      standardSlippage: SLIPPAGE,
      heldBack,
      isPlain,
    }),
    rebalanceDays,
    slippage,
    // A test that was asked to end in the past has no "last 12 months" of today's
    isPastPeriod: Boolean(endDate || heldBack),
    maxShare,
    skipped,
    // What each stock is, and how deep its pool is against what this plan would put into it
    stocks: tested.map(({ symbol, impact }) => {
      const known = market.find(stock => stock.symbol === symbol);
      return {
        symbol,
        name: known?.name,
        liquidity: known?.liquidity ?? 0,
        impact,
      };
    }),
    asOf: dates.at(-1) ?? "",
  };
}

export const STEPS = [
  "Read the idea",
  "Get prices",
  "Backtest",
  "Risk check",
  "Results",
] as const;

// Where a step of a run is, by how many are done
function getStepState(index: number, done: number): AgentStep["state"] {
  if (index < done) return "done";
  if (index === done) return "running";
  return "waiting";
}

// The run as the person sees it: what is done, what is being done, what is waiting, and each notebook once it is made
function describeProgress(
  done: number,
  urls: Record<string, string> = {}
): AgentStep[] {
  return STEPS.map((label, i) => ({
    label,
    state: getStepState(i, done),
    ...(urls[label] && { url: urls[label] }),
  }));
}

// The block that heads each part of the report, from where its cell was in the plan and the ids Sandworm gave the cells, in that order
function findSectionBlocks(
  sections: NotebookPlan["sections"],
  added: { id: string }[]
) {
  const entries = Object.entries(sections).flatMap(([section, position]) => {
    const id = added[position ?? -1]?.id;
    return id ? [[section, id] as const] : [];
  });
  return Object.fromEntries(entries) as Partial<Record<SectionId, string>>;
}

// What this producer asks of Sandworm: it makes a notebook, fills it and runs it itself
export type TemplateClient = Pick<
  SandwormClient,
  "workspaceId" | "createNotebook" | "addCells" | "run"
>;

type Options = {
  baseUrl: string;
  client?: (token: string) => TemplateClient;
  getPrices?: typeof getDailyPrices;
  // The stocks on offer, which says which aren't listed yet and how deep each pool is
  market?: () => Promise<Stock[]>;
  // What each share's company had reported, for a ranking that reads it
  readAccounts?: ReadAccounts;
  // The stocks' marks on the scorecard today, kept with the report
  score?: ScoreStocks;
  plan?: (
    inputs: Parameters<typeof buildResearchNotebook>[0],
    context: NotebookContext
  ) => NotebookPlan;
};

type Found = Pick<
  Awaited<ReturnType<typeof buildInputs>>,
  | "inputs"
  | "panic"
  | "testedWith"
  | "maxShare"
  | "asOf"
  | "skipped"
  | "stocks"
  | "rebalanceDays"
  | "slippage"
  | "isPastPeriod"
> & { scorecard?: ScorecardSnapshot };

// What the notebook printed, written up as the result. Whoever made the notebook, a person's template or Sandworm's agent, it is read the same.
export function buildResult(
  lines: Printed[],
  record: StrategyRecord,
  found: Found,
  notebook: { title: string; url: string },
  blocks?: Partial<Record<SectionId, string>>
) {
  const backtest = lines.find(({ kind }) => kind === "backtest") as
    Backtest | undefined;
  const risk = lines.find(({ kind }) => kind === "risk") as Risk | undefined;
  const growth = lines.find(({ kind }) => kind === "growth") as
    Series | undefined;
  const drawdown = lines.find(({ kind }) => kind === "drawdown") as
    Series | undefined;
  if (!backtest || !risk || !growth || !drawdown)
    throw new SandwormError("The notebook didn't print its results");
  const equal = lines.find(({ kind }) => kind === "equal") as
    Findings["equal"] | undefined;
  const evidence = lines.find(({ kind }) => kind === "evidence") as
    EvidenceLine | undefined;

  const { inputs, panic, maxShare, asOf, skipped, stocks, testedWith } = found;
  const { rebalanceDays, slippage, isPastPeriod, scorecard } = found;
  // A name for the strategy, when whoever researched it chose one: the notebook's agent prints it as a line of its own
  const nameLine = lines.findLast(({ kind }) => kind === "name");
  const name =
    typeof nameLine?.name === "string" ? nameLine.name.trim().slice(0, 60) : "";

  const result = toResult(
    { backtest, risk, growth, drawdown, equal, evidence },
    {
      notebook,
      dates: inputs.dates,
      panic,
      testedWith,
      scorecard,
      hasSchedule: record.rules.some(rule => rule.type === RULE_TYPE.schedule),
      hasMethod: hasMethod(record.rules),
      rebalanceDays,
      slippage,
      isPastPeriod,
      maxShare,
      skipped,
      stocks,
      asOf,
      priorities: findPriorities(record.brief, record.rules),
      prices: `Daily closes from Yahoo Finance, to ${asOf}; the S&P 500 is SPY.${
        needsAccounts(record.rules) ? " Company accounts from SEC filings." : ""
      }`,
    }
  );
  // Which block of the notebook each part of the report is built from, so a part of the report can link to its own block
  return {
    ...result,
    ...(blocks && Object.keys(blocks).length ? { blocks } : {}),
    ...(name ? { name } : {}),
  };
}

// What the notebook says about the strategy besides its prices: the person's words and rules, and what the design left out or assumed
function buildContext(
  record: StrategyRecord,
  { maxShare, stocks, scorecard }: Found
): NotebookContext {
  return {
    scorecard,
    idea: record.brief,
    rules: record.rules.map(describeRule),
    notes: record.assumption ? [record.assumption] : [],
    maxShare,
    stocks: stocks.map(({ symbol, name, liquidity, impact }) => ({
      symbol,
      name,
      liquidity,
      impact,
    })),
  };
}

// A notebook that is in no folder, for a run that wasn't told where to put it
async function ownNotebook(sandworm: TemplateClient, title: string) {
  const workspaceId = await sandworm.workspaceId();
  const { id, url } = await sandworm.createNotebook(workspaceId, title);
  return { workspaceId, id, url };
}

// Does the research on Sandworm, as the person: real prices for the stocks, a backtest notebook and a risk notebook built and run in their
// workspace, and what those printed written up as the result. What goes in the notebooks is `plan`; it is the one thing to swap for
// notebooks that Sandworm's own agent writes, as long as they end by printing their result lines.
export function createSandwormProducer({
  baseUrl,
  client = token => createSandwormClient({ baseUrl, token }),
  getPrices = getDailyPrices,
  market = async () => [],
  readAccounts = NO_PAST.accounts,
  score = async () => [],
  plan = buildResearchNotebook,
}: Options): Producer {
  return {
    runner: "sandworm",
    needsSandworm: true,
    async run(record, context) {
      const { sandwormToken, newNotebook } = context;
      const progress = context.progress ?? (async () => {});
      if (!sandwormToken)
        throw new SandwormError(
          "Sandworm has signed you out. Connect Sandworm again"
        );
      await progress(describeProgress(1));
      const built = await buildInputs(
        record,
        getPrices,
        await market(),
        context.tried,
        readAccounts
      );
      const symbols = (record.orders ?? []).map(({ symbol }) => symbol);
      const scorecard = await takeSnapshot(symbols, record.rules, score);
      const found = { ...built, scorecard };
      const { inputs } = found;
      await progress(describeProgress(2));
      const sandworm = client(sandwormToken);

      const { title, cells, sections } = plan(
        inputs,
        buildContext(record, found)
      );
      const made = newNotebook
        ? await newNotebook(sandworm, record)
        : await ownNotebook(sandworm, title);
      const { workspaceId, id, url } = made;
      // Both parts are linked from their steps as soon as the notebook exists, while it is still being filled and run
      const urls = { [STEPS[2]]: url, [STEPS[3]]: url };
      await progress(describeProgress(2, urls));
      const added = await sandworm.addCells(workspaceId, id, cells);
      const blocks = findSectionBlocks(sections, added);
      const runnable = added
        .filter(({ kind }) => kind === "python")
        .map(({ id: cellId }) => cellId);
      const ran = await sandworm.run(workspaceId, id, runnable);
      const failed = ran.find(({ state }) => state === "error");
      if (failed)
        throw new SandwormError(
          `A notebook cell failed: ${failed.error?.slice(0, 200) ?? "no reason given"}`
        );
      const lines = readPrinted(ran);
      await progress(describeProgress(STEPS.length - 1, urls));

      return buildResult(lines, record, found, { title, url }, blocks);
    },
  };
}
