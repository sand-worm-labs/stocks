import { SWAP_FEE_RATE } from "@/features/strategies/trading/trade.constants";
import { BENCHMARK, getDailyPrices, shareOf } from "@/features/research/prices";
import { findPriorities } from "@/features/research/report-spec";
import { STANDARD_PERIOD_DAYS } from "@/features/research/test-settings";
import {
  cutToPeriod,
  lookbackOf,
  yearsToFetch,
} from "@/features/research/test-window";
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
  type Risk,
  type Series,
  SLIPPAGE,
  toResult,
} from "./report";
import { RULE_TYPE } from "@/features/strategies/rules/rules.constants";

const DEFAULT_PAUSE_DAYS = 63;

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
    pause: stop?.pause ?? DEFAULT_PAUSE_DAYS,
    maxShare: max?.limit,
  };
}

// What the notebooks are given for a strategy: the plan's weights, and real prices for the stocks that have them. A stock that isn't listed
// yet (a pre-IPO token) has no share price history, and a ticker that looks like it may be some other company's, so it is left out and said
// so, its share counting as cash.
export async function buildInputs(
  record: StrategyRecord,
  getPrices: typeof getDailyPrices,
  market: Stock[] = []
) {
  const orders = record.orders ?? [];
  const budget = orders.reduce((sum, { spend }) => sum + spend, 0);
  if (!orders.length || !budget)
    throw new SandwormError("This strategy has no stocks to test");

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
  const prices = await getPrices(
    [...new Set([...tested.map(({ symbol }) => shareOf(symbol)), ...named])],
    yearsToFetch(periodDays, lookback)
  );
  const { dates, closes, before, warmUpDays, isShortOfPeriod } = cutToPeriod(
    prices,
    periodDays,
    lookback
  );
  const weights = Object.fromEntries(
    tested.map(({ symbol, spend }) => [
      shareOf(symbol),
      spend / (record.budget || budget),
    ])
  );
  const { stop, pause, maxShare } = readLimits(record);
  return {
    inputs: {
      name: record.name,
      weights,
      stop,
      pause,
      rules,
      budget: record.budget || budget,
      cost: SWAP_FEE_RATE + SLIPPAGE,
      dates,
      closes,
      before,
      periodDays: isShortOfPeriod ? undefined : periodDays,
      benchmark: BENCHMARK,
    },
    // Only a limit they set: with none, the report says there is none
    panic: stop ?? undefined,
    testedWith: describeRun(record.rules, settings, {
      from: dates[0] ?? "",
      to: dates.at(-1) ?? "",
      isShortOfPeriod,
      lookback,
      warmUpDays,
      defaultPause: DEFAULT_PAUSE_DAYS,
      slippage: SLIPPAGE,
    }),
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
  plan?: (
    inputs: Parameters<typeof buildResearchNotebook>[0],
    context: NotebookContext
  ) => NotebookPlan;
};

type Found = Pick<
  Awaited<ReturnType<typeof buildInputs>>,
  "inputs" | "panic" | "testedWith" | "maxShare" | "asOf" | "skipped" | "stocks"
>;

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

  const { inputs, panic, maxShare, asOf, skipped, stocks, testedWith } = found;
  // A name for the strategy, when whoever researched it chose one: the notebook's agent prints it as a line of its own
  const nameLine = lines.findLast(({ kind }) => kind === "name");
  const name =
    typeof nameLine?.name === "string" ? nameLine.name.trim().slice(0, 60) : "";

  const result = toResult(
    { backtest, risk, growth, drawdown },
    {
      notebook,
      dates: inputs.dates,
      panic,
      testedWith,
      hasSchedule: record.rules.some(rule => rule.type === RULE_TYPE.schedule),
      maxShare,
      skipped,
      stocks,
      asOf,
      priorities: findPriorities(record.brief, record.rules),
      prices: `Daily closes from Yahoo Finance, to ${asOf}; the S&P 500 is SPY.`,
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
  { maxShare, stocks }: Found
): NotebookContext {
  return {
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
      const found = await buildInputs(record, getPrices, await market());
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
