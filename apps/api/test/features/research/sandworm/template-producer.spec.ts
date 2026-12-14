import { DEFAULT_WEIGHTS } from "@/features/scorecard/score";
import { execFileSync } from "node:child_process";

import { researchResultSchema } from "@/features/research/research-result";

import {
  createSandwormClient,
  SandwormError,
} from "@/infrastructure/sandworm/sandworm.client";
import {
  buildResearchNotebook,
  RESULT_MARKER,
} from "@/features/research/sandworm/notebooks";
import {
  REPORT_SECTIONS,
  getSectionTitle,
} from "@/features/research/report-outline";
import {
  createSandwormProducer,
  buildInputs,
  readLimits,
  type TemplateClient,
} from "@/features/research/sandworm/template-producer";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

const days = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)
  );
// Prices that rise a little each day: the stocks faster than the benchmark
const rising = (count: number, rate: number) =>
  Array.from(
    { length: count },
    (_, i) => Math.round(100 * (1 + rate) ** i * 100) / 100
  );
const getPrices = async (tickers: string[]) => ({
  dates: days(400),
  closes: {
    ...Object.fromEntries(
      tickers.map((ticker, i) => [ticker, rising(400, 0.0006 + i * 0.0002)])
    ),
    SPY: rising(400, 0.0002),
  },
});

const record = {
  id: "r1",
  name: "Robotics",
  budget: 500,
  rules: [
    { type: "max-weight", limit: 0.5 },
    { type: "portfolio-stop", limit: 0.2 },
  ],
  orders: [
    { symbol: "NVDAc", spend: 200, receive: 2, impact: 0 },
    { symbol: "TSLAc", spend: 200, receive: 1, impact: 0 },
  ],
} as unknown as StrategyRecord;

// Runs the python of a notebook plan for real, as Sandworm would, and returns the lines it printed
// Sandworm's plotting is stood in for by modules that draw nothing, so the cells that print a chart's series run here too
const STUBS = `
import sys, types
class _Any:
    def __init__(self, *a, **k): pass
    def add_trace(self, *a, **k): pass
    def update_layout(self, *a, **k): pass
plotly = types.ModuleType("plotly"); go = types.ModuleType("plotly.graph_objects")
go.Figure = go.Scatter = go.Bar = go.Heatmap = go.Histogram = _Any
theme = types.ModuleType("sandworm_theme"); theme.chart = lambda *a, **k: None
tearsheet = types.ModuleType("nautilus_trader.analysis.tearsheet"); tearsheet.__getattr__ = lambda name: _Any
sys.modules.update({"plotly": plotly, "plotly.graph_objects": go, "sandworm_theme": theme, "nautilus_trader.analysis.tearsheet": tearsheet})
`;

function printedBy(plan: ReturnType<typeof buildResearchNotebook>) {
  const code = [
    STUBS,
    ...plan.cells
      .filter(({ type }) => type === "python")
      .map(({ content }) => content),
  ].join("\n");
  return execFileSync("python3", ["-I", "-c", code], { encoding: "utf8" });
}

function runPython(plan: ReturnType<typeof buildResearchNotebook>) {
  return printedBy(plan)
    .split("\n")
    .filter(line => line.startsWith(RESULT_MARKER))
    .map(
      line =>
        JSON.parse(line.slice(RESULT_MARKER.length)) as Record<
          string,
          unknown
        > & { kind: string }
    );
}

// The lines it printed, by what each is of
function printedByKind(plan: ReturnType<typeof buildResearchNotebook>) {
  return Object.fromEntries(runPython(plan).map(line => [line.kind, line]));
}

const hasNautilus = (() => {
  try {
    // The test is run in NautilusTrader, as Sandworm's notebooks have it installed
    execFileSync("python3", ["-c", "import nautilus_trader"]);
    return true;
  } catch {
    return false;
  }
})();

describe("what the strategy asks for", () => {
  it("is read from its rules", () => {
    expect(readLimits(record)).toEqual({ stop: 0.2, pause: 63, maxShare: 0.5 });
    expect(readLimits({ rules: [] })).toEqual({
      stop: null,
      pause: 63,
      maxShare: undefined,
    });
  });

  it("gives the notebooks the plan's weights, as the shares the tokens follow, with real prices for them", async () => {
    const { inputs, panic } = await buildInputs(record, getPrices);
    expect(inputs.weights).toEqual({ NVDA: 0.4, TSLA: 0.4 });
    expect(Object.keys(inputs.closes).sort()).toEqual(["NVDA", "SPY", "TSLA"]);
    expect(panic).toBe(0.2);
  });

  it("gives the notebooks every rule, its tickers as the shares they follow, and prices for a stock only a rule reads", async () => {
    const asked: string[][] = [];
    const sellWhen = {
      type: "sell-when",
      condition: {
        left: { symbol: "AAPLc", indicator: { kind: "price" } },
        op: ">",
        right: { value: 1 },
      },
    };
    const { inputs } = await buildInputs(
      { ...record, rules: [...record.rules, sellWhen] } as StrategyRecord,
      async tickers => (asked.push(tickers), getPrices(tickers))
    );
    expect(asked).toEqual([["NVDA", "TSLA", "AAPL"]]);
    expect(inputs.rules?.[2]).toMatchObject({
      condition: { left: { symbol: "AAPL" } },
    });
    expect(inputs.budget).toBe(500);
  });

  it("leaves out a stock that isn't listed yet, counting its share as cash, instead of testing it on another company's prices", async () => {
    const withToken = {
      ...record,
      orders: [
        ...(record.orders ?? []),
        { symbol: "ANTc", spend: 100, receive: 1, impact: 0 },
      ],
    } as StrategyRecord;
    const asked: string[][] = [];
    const { inputs, skipped } = await buildInputs(
      withToken,
      async tickers => (asked.push(tickers), getPrices(tickers)),
      [{ symbol: "ANTc", name: "Anthropic", preIpo: true, liquidity: 500_000 }]
    );
    expect(asked).toEqual([["NVDA", "TSLA"]]);
    expect(skipped).toEqual(["ANTc"]);
    expect(inputs.weights).toEqual({ NVDA: 0.4, TSLA: 0.4 });
  });

  it("says so on the report, as a caution", async () => {
    const withToken = {
      ...record,
      orders: [
        ...(record.orders ?? []),
        { symbol: "ANTc", spend: 100, receive: 1, impact: 0 },
      ],
    } as StrategyRecord;
    const producer = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      market: async () => [
        { symbol: "ANTc", name: "Anthropic", preIpo: true, liquidity: 500_000 },
      ],
      client: () =>
        fakeSandworm({
          n1: line(backtest) + line(growth) + line(risk) + line(drawdown),
        }),
    });
    const result = await producer.run!(withToken, { sandwormToken: "t" });
    expect(
      result.checks.find(({ text }) => text.includes("ANTc"))?.text
    ).toMatch(/not listed yet.*counted as cash/);
  });

  it("chooses no loss limit for them, and says none was set", async () => {
    const result = await createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () =>
        fakeSandworm({
          n1: line(backtest) + line(growth) + line(risk) + line(drawdown),
        }),
    }).run!({ ...record, rules: [] }, { sandwormToken: "t" });

    const words = JSON.stringify(result);
    expect(words).not.toMatch(/panic|−20%/);
    expect(result.charts[1]?.mark).toBeUndefined();
    expect(result.checks.map(({ text }) => text).join(" ")).toContain(
      "You set no loss limit"
    );
    expect(result.verdict?.label).toBe("Ahead of the S&P 500");
  });

  it("tests the period that was asked for, and says it was", async () => {
    const asked: (number | undefined)[] = [];
    const { inputs, testedWith } = await buildInputs(
      {
        ...record,
        research: { startedAt: "", settings: { periodDays: 90 } },
      },
      async (tickers, years) => (asked.push(years), getPrices(tickers))
    );
    expect(asked).toEqual([1]);
    expect(inputs.dates).toHaveLength(91);
    expect(testedWith[0]).toEqual({
      label: "Period",
      value: `90 days: ${inputs.dates[0]} to ${inputs.dates.at(-1)}`,
      by: "you",
    });
  });

  it("reads a test under a year over the test, not as a yearly rate", async () => {
    const short = {
      ...backtest,
      isShort: true,
      days: 90,
      total: 0.04,
      benchTotal: 0.01,
    };
    const result = await createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () =>
        fakeSandworm({
          n1: line(short) + line(growth) + line(risk) + line(drawdown),
        }),
    }).run!(record, { sandwormToken: "t" });

    expect(result.headline).toMatch(/^Over 90 days .* \+4\.0%/);
    expect(result.verdict?.label).toBe("Too short a test to judge");
    expect(result.metrics.map(({ label }) => label)).not.toContain(
      "Return a year"
    );
    expect(JSON.stringify(result.metrics)).not.toContain("a year");
    expect(researchResultSchema.safeParse(result).success).toBe(true);
  });

  it("refuses a strategy with nothing to test", async () => {
    await expect(
      buildInputs({ ...record, orders: [] } as StrategyRecord, getPrices)
    ).rejects.toBeInstanceOf(SandwormError);
    await expect(
      buildInputs(record, getPrices, [
        { symbol: "NVDAc", name: "n", preIpo: true },
        { symbol: "TSLAc", name: "t", preIpo: true },
      ])
    ).rejects.toThrow(/none of this strategy's stocks are listed/i);
  });
});

const describeWithNautilus = hasNautilus ? describe : describe.skip;

describeWithNautilus("the notebooks' own test, run in python", () => {
  it("prints a backtest and a risk result that add up", async () => {
    const { inputs } = await buildInputs(record, getPrices);
    // One notebook, run from top to bottom in one go as Sandworm runs it: the backtest and its chart, then the risk and its chart
    const { backtest, growth, drawdown, risk } = printedByKind(
      buildResearchNotebook(inputs)
    );

    expect(backtest).toMatchObject({ kind: "backtest", stops: 0 });
    // Both stocks rise faster than the benchmark here, so the strategy beats it, and it never falls far from a peak
    expect(backtest!.cagr as number).toBeGreaterThan(
      backtest!.benchCagr as number
    );
    expect(backtest!.beta as number).toBeGreaterThan(0);
    expect(backtest!.positiveMonths as number).toBeGreaterThan(0.5);
    expect(
      (backtest!.year as { bad: number; good: number }).bad
    ).toBeLessThanOrEqual((backtest!.year as { good: number }).good);
    expect(growth).toMatchObject({ kind: "growth" });
    expect((growth!.strategy as number[])[0]).toBe(1);
    expect((growth!.idx as number[]).at(-1)).toBe(399);
    expect(drawdown).toMatchObject({ kind: "drawdown" });
    expect(JSON.stringify(growth).length).toBeLessThan(4000);

    expect(risk).toMatchObject({ kind: "risk" });
    expect(risk!.maxDrawdown as number).toBeGreaterThan(-0.01);
    const shares = (risk!.risk as { riskShare: number }[]).map(
      ({ riskShare }) => riskShare
    );
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 1);
  });

  it("reads as the report does: one notebook with its parts numbered and named as the report's are, each with its numbers printed in words", async () => {
    const { inputs } = await buildInputs(record, getPrices);
    const plan = buildResearchNotebook(inputs, {
      idea: "Grow 500 USDC in two stocks",
      rules: ["Max 50% in any one stock"],
      notes: ["Nothing on Base matches oil."],
      maxShare: 0.5,
      stocks: [{ symbol: "NVDAc", liquidity: 900000, impact: 0.002 }],
    });

    // The first cell says what the notebook is, what was asked and what is in it
    const start = plan.cells[0]!;
    expect(start).toMatchObject({ type: "markdown", title: "Start here" });
    expect(start.content).toContain("Grow 500 USDC in two stocks");
    expect(start.content).toContain("Max 50% in any one stock");
    expect(start.content).toContain("Nothing on Base matches oil.");
    for (const { id } of REPORT_SECTIONS)
      expect(start.content).toContain(getSectionTitle(id));

    // Each part has a heading cell with its number and name, in the report's order, and the plan says where each starts
    const headings = plan.cells.filter(
      ({ type, title }) => type === "markdown" && /^\d · /.test(title)
    );
    expect(headings.map(({ title }) => title)).toEqual(
      REPORT_SECTIONS.map(({ id }) => getSectionTitle(id))
    );
    for (const { id } of REPORT_SECTIONS)
      expect(plan.cells[plan.sections[id]!]?.title).toBe(getSectionTitle(id));

    // The working is written once: the test's own code isn't repeated in each part
    expect(
      plan.cells.filter(({ content }) => content.includes("def simulate"))
        .length
    ).toBe(1);

    // What it prints is for a person to read, beside the lines Stocks reads
    const text = printedBy(plan);
    expect(text).toMatch(/Over \d+(\.\d+)? years it grew/);
    expect(text).toMatch(/Return a year\s+[+-]\d/);
    expect(text).toMatch(/Your cap is 50% in one stock/);
    expect(text).toMatch(/The worst month was/);
    expect(text).toMatch(/NVDAc\s+900,000/);
    expect(text).toMatch(/Its own return a year/);
  });

  it("runs a 90-day test on 90 days, and lets a rule that looks back act from the first", async () => {
    const buyAboveAverage = {
      type: "buy-when",
      condition: {
        left: { symbol: "NVDAc", indicator: { kind: "price" } },
        op: ">",
        right: { symbol: "NVDAc", indicator: { kind: "sma", days: 100 } },
      },
    };
    const asked = {
      ...record,
      rules: [buyAboveAverage],
      research: { startedAt: "", settings: { periodDays: 90 } },
    } as unknown as StrategyRecord;
    const { inputs } = await buildInputs(asked, getPrices);
    const { backtest, growth } = printedByKind(buildResearchNotebook(inputs));

    expect(backtest).toMatchObject({ isShort: true, days: 90 });
    // With no earlier prices the average wouldn't exist for 100 days, and the money would never leave cash
    expect((growth!.strategy as number[]).at(-1)).toBeGreaterThan(1);
  });

  it("sells everything when the portfolio stop is hit, and waits before buying again", async () => {
    const { inputs } = await buildInputs(record, getPrices);
    // Prices that halve on day 100 and then stay flat
    const crash = Object.fromEntries(
      Object.entries(inputs.closes).map(([ticker, series]) => [
        ticker,
        series.map((price, i) =>
          i >= 100 && ticker !== "SPY" ? price / 2 : price
        ),
      ])
    );
    const { risk } = printedByKind(
      buildResearchNotebook({ ...inputs, closes: crash })
    );
    expect(risk).toMatchObject({ kind: "risk", stops: 1 });
  });

  it("sets the plan against the same stocks in equal parts, and nudges each setting", async () => {
    const { inputs } = await buildInputs(record, getPrices);
    const lines = printedByKind(buildResearchNotebook(inputs));

    expect(lines.equal!.values).toHaveLength(
      (lines.growth!.idx as number[]).length
    );
    expect(lines.evidence).toMatchObject({
      plain: false,
      days: 400,
      heldBack: null,
      tried: 1,
      latest: { days: 119 },
    });
    const nudged = (lines.evidence!.nudges as { id: string }[]).map(
      ({ id }) => id
    );
    expect(nudged).toEqual([
      "start-21",
      "start-63",
      "rebalance-sooner",
      "rebalance-later",
      "cost-doubled",
      "limits-tighter",
      "limits-looser",
    ]);
    // Every line has to be short enough for Sandworm to keep whole
    for (const line of Object.values(lines))
      expect(JSON.stringify(line).length).toBeLessThan(4000);
  });

  it("sets a plan that is equal parts already against the market alone", async () => {
    const plain = { ...record, rules: [] } as StrategyRecord;
    const { inputs } = await buildInputs(plain, getPrices);
    const lines = printedByKind(buildResearchNotebook(inputs));
    expect(lines.equal).toBeUndefined();
    expect(lines.evidence).toMatchObject({ plain: true, equal: null });
  });

  it("asks more of a lead the more variants were tried", async () => {
    const { inputs } = await buildInputs(record, getPrices, [], 20);
    const { evidence } = printedByKind(buildResearchNotebook(inputs));
    // One try needs 1.64, twenty need 2.81
    expect(evidence).toMatchObject({ tried: 20, bar: 2.81 });
  });

  it("keeps the latest days out of the notebook altogether when asked to", async () => {
    const asked = {
      ...record,
      research: { startedAt: "", settings: { holdBack: true } },
    } as unknown as StrategyRecord;
    const { inputs, testedWith } = await buildInputs(asked, getPrices);
    const all = days(400);

    expect(inputs.dates.at(-1)).toBe(all[279]);
    for (const series of Object.values(inputs.closes))
      expect(series).toHaveLength(280);
    expect(testedWith).toContainEqual({
      label: "Unseen",
      value: `The latest 120 trading days, from ${all[280]}, not looked at`,
      by: "you",
    });
    const { evidence } = printedByKind(buildResearchNotebook(inputs));
    expect(evidence).toMatchObject({
      latest: null,
      heldBack: { days: 120, from: all[280] },
    });
  });

  // NVDA leads for the first half and falls in the second; TSLA does the opposite
  const turning = async () => ({
    dates: days(700),
    closes: {
      NVDA: Array.from({ length: 700 }, (_, i) =>
        i < 450 ? 100 * 1.004 ** i : 100 * 1.004 ** 450 * 0.996 ** (i - 450)
      ),
      TSLA: Array.from({ length: 700 }, (_, i) =>
        i < 450 ? 100 * 0.999 ** i : 100 * 0.999 ** 450 * 1.004 ** (i - 450)
      ),
      SPY: rising(700, 0.0002),
    },
  });

  it("ranks at each rebalance from the prices up to then, and holds only the best", async () => {
    const ranked = {
      ...record,
      rules: [{ type: "pick-top", by: "momentum", count: 1 }],
      strategy: {
        root: {
          type: "group",
          weighting: "equal",
          children: [
            { node: { type: "asset", symbol: "NVDAc" } },
            { node: { type: "asset", symbol: "TSLAc" } },
          ],
        },
      },
      research: { startedAt: "", settings: { periodDays: 365 } },
    } as unknown as StrategyRecord;
    const { inputs } = await buildInputs(ranked, turning);
    expect(inputs.weights).toEqual({ NVDA: 0.5, TSLA: 0.5 });
    const { backtest, risk } = printedByKind(buildResearchNotebook(inputs));

    // Had it known the turn, or held both, it would look quite different: it holds the leader of the time, then moves to the new one
    const held = risk!.risk as { symbol: string; weight: number }[];
    for (const { weight } of held) expect(weight).toBeGreaterThan(0.15);
    expect(held.reduce((sum, { weight }) => sum + weight, 0)).toBeCloseTo(1, 1);
    expect(backtest!.total as number).not.toBeUndefined();
  });
});

describe("a plan ranked by company accounts", () => {
  const ranked = {
    ...record,
    rules: [{ type: "pick-top", by: "quality", count: 1 }],
    strategy: {
      root: {
        type: "group",
        weighting: "equal",
        children: [
          { node: { type: "asset", symbol: "NVDAc" } },
          { node: { type: "asset", symbol: "TSLAc" } },
        ],
      },
    },
    research: { startedAt: "", settings: { periodDays: 365 } },
  } as unknown as StrategyRecord;
  // TSLA is the better business until NVDA files a better quarter part of the way through
  const filed = (day: string, end: string, quality: number) => ({
    filed: day,
    end,
    quality,
  });
  const readAccounts = async (ticker: string) => {
    const usual = ticker === "NVDA" ? 0.4 : 0.5;
    return [
      filed("2024-01-05", "2023-12-31", usual),
      filed("2024-05-01", "2024-03-31", usual),
      filed("2024-08-01", "2024-06-30", usual),
      filed("2024-11-01", "2024-09-30", ticker === "NVDA" ? 0.9 : 0.5),
    ];
  };

  it("is given what each company had filed, and by when", async () => {
    const { inputs } = await buildInputs(
      ranked,
      getPrices,
      [],
      1,
      readAccounts
    );

    expect(Object.keys(inputs.accounts!)).toEqual(["NVDA", "TSLA"]);
  });

  it("isn't tested when the accounts can't be had, rather than holding everything", async () => {
    await expect(buildInputs(ranked, getPrices)).rejects.toThrow(
      "company accounts"
    );
  });

  (hasNautilus ? it : it.skip)(
    "is followed by the test from the filings of each date",
    async () => {
      const { inputs } = await buildInputs(
        ranked,
        getPrices,
        [],
        1,
        readAccounts
      );
      const { backtest, risk } = printedByKind(buildResearchNotebook(inputs));

      const held = risk!.risk as { symbol: string; weight: number }[];
      const weightOf = (symbol: string) =>
        held.find(one => one.symbol === symbol)!.weight;
      // One at a time, and each of them for part of the period
      expect(weightOf("NVDA")).toBeGreaterThan(0.15);
      expect(weightOf("TSLA")).toBeGreaterThan(0.15);
      expect(backtest!.total as number).toBeGreaterThan(0);
    }
  );
});

// A Sandworm that makes notebooks, takes their cells, and "prints" what each notebook is told to
function fakeSandworm(
  prints: Record<string, string>,
  ran: string[] = []
): TemplateClient {
  let count = 0;
  return {
    workspaceId: async () => "ws",
    createNotebook: async (_ws, title) => ({
      id: `n${++count}`,
      url: `https://app.sandwormlab.xyz/workspace/ws/documents/n${count}/notebook/edit#${encodeURIComponent(title)}`,
    }),
    addCells: async (_ws, _id, cells) =>
      cells.map(({ type }, i) => ({ id: `c${count}-${i}`, kind: type })),
    run: async (_ws, id) => {
      ran.push(id);
      return [
        {
          id: "x",
          state: "success",
          outputs: [{ type: "stdout", text: prints[id] ?? "" }],
        },
      ];
    },
  };
}

const line = (value: unknown) => `${RESULT_MARKER}${JSON.stringify(value)}\n`;
const backtest = {
  kind: "backtest",
  years: 3,
  from: "2023-11-27",
  to: "2026-11-24",
  cagr: 0.2,
  benchCagr: 0.166,
  sharpe: 0.8,
  beta: 0.9,
  alpha: 0.03,
  recent: { strategy: -0.057, bench: 0.091 },
  stops: 2,
  volatility: 0.31,
  positiveMonths: 0.62,
  year: { bad: -0.18, typical: 0.14, good: 0.52 },
};
const growth = {
  kind: "growth",
  idx: [0, 399],
  strategy: [1, 1.1],
  bench: [1, 1.05],
};
const drawdown = {
  kind: "drawdown",
  idx: [0, 399],
  strategy: [0, -3],
  bench: [0, -1],
};
const risk = {
  kind: "risk",
  maxDrawdown: -0.237,
  benchMaxDrawdown: -0.19,
  worstMonth: { label: "2026-11", value: -0.113 },
  stops: 2,
  risk: [
    { symbol: "NVDA", weight: 0.4, riskShare: 0.6 },
    { symbol: "TSLA", weight: 0.4, riskShare: 0.4 },
  ],
  alone: [
    { symbol: "NVDA", cagr: 0.35, maxDrawdown: -0.37 },
    { symbol: "TSLA", cagr: 0.12, maxDrawdown: -0.5 },
  ],
};

describe("the Sandworm producer", () => {
  it("builds the one notebook, runs only what is python, and writes the result from what they printed", async () => {
    const ran: string[] = [];
    const producer = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () =>
        fakeSandworm(
          { n1: line(backtest) + line(growth) + line(risk) + line(drawdown) },
          ran
        ),
    });
    const result = await producer.run!(record, { sandwormToken: "t" });

    expect(researchResultSchema.safeParse(result).success).toBe(true);
    expect(ran).toEqual(["n1"]);
    // Each part of the report names the block of the one notebook it is built from, in the report's own order
    expect(Object.keys(result.blocks ?? {})).toEqual(
      REPORT_SECTIONS.map(({ id }) => id)
    );
    expect(result.blocks?.answer).toMatch(/^c1-\d+$/);
    expect(result.isExample).toBe(false);
    expect(result.notebook.title).toContain("Backtest");
    // Both parts of the one notebook are linked from their steps
    expect(result.steps.find(({ label }) => label === "Backtest")?.url).toBe(
      result.notebook.url
    );
    expect(result.steps.find(({ label }) => label === "Risk check")?.url).toBe(
      result.notebook.url
    );
    expect(result.metrics).toContainEqual(
      expect.objectContaining({
        label: "Return a year",
        value: "+20.0%",
        note: "S&P 500 +16.6%",
      })
    );
    // The fall past what they'd panic at is said, not hidden
    expect(result.verdict).toEqual({
      tone: "warn",
      label: "Ahead, but past your limit",
    });
    expect(
      result.checks.some(
        ({ tone, text }) => tone === "bad" && text.includes("past the −20%")
      )
    ).toBe(true);
    expect(result.charts[1]?.mark?.value).toBe(-20);
  });

  const scored = {
    symbol: "NVDAc",
    name: "NVIDIA's",
    scorecard: { score: 72, parts: { price: 27, business: 95 } },
    figures: { momentum: -0.19, quality: 0.62 },
  };
  const printed = {
    n1: line(backtest) + line(growth) + line(risk) + line(drawdown),
  };

  it("keeps how the stocks marked that day with the report", async () => {
    const result = await createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      score: async () => [scored],
      client: () => fakeSandworm(printed),
    }).run!(record, { sandwormToken: "t" });

    expect(researchResultSchema.safeParse(result).success).toBe(true);
    expect(result.scorecard?.stocks).toEqual([
      {
        symbol: "NVDAc",
        name: "NVIDIA's",
        score: 72,
        parts: { price: 27, business: 95 },
      },
    ]);
  });

  it("stands without marks when they can't be had", async () => {
    const result = await createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      score: async () => {
        throw new Error("no sources");
      },
      client: () => fakeSandworm(printed),
    }).run!(record, { sandwormToken: "t" });

    expect(result.scorecard).toBeUndefined();
  });

  it("shows the working of the marks in the notebook", async () => {
    const { inputs } = await buildInputs(record, getPrices);
    const plan = buildResearchNotebook(inputs, {
      scorecard: {
        asOf: "2026-12-14",
        weights: DEFAULT_WEIGHTS,
        stocks: [scored],
      },
    });
    const cell = plan.cells.find(({ title }) => title === "The scorecard")!;

    const shown = execFileSync(
      "python3",
      ["-I", "-c", `import json\n${cell.content}`],
      { encoding: "utf8" }
    );

    expect(shown).toContain("NVDAc: 72 out of 100");
    expect(shown).toContain("momentum");
    expect(shown).toContain("parts: price 27, business 95");
  });

  it("leads with the numbers the person's words point to, each with what it means", async () => {
    const run = (brief: string) =>
      createSandwormProducer({
        baseUrl: "https://x/api",
        getPrices,
        client: () =>
          fakeSandworm({
            n1: line(backtest) + line(growth) + line(risk) + line(drawdown),
          }),
      }).run!({ ...record, brief } as StrategyRecord, { sandwormToken: "t" });

    const worried = await run("Grow 500 USDC. I'd panic at -20%");
    expect(worried.metrics).toHaveLength(4);
    expect(worried.metrics.slice(0, 2).map(({ label }) => label)).toEqual([
      "Worst drop",
      "Return a year",
    ]);

    const beating = await run("I want to beat the S&P 500 with robotics");
    expect(beating.metrics.map(({ label }) => label)).toContain(
      "Against the S&P 500"
    );
    expect(beating.metrics.map(({ label }) => label)).not.toEqual(
      worried.metrics.map(({ label }) => label)
    );

    for (const { help } of [...worried.metrics, ...beating.metrics])
      expect(help?.length).toBeGreaterThan(40);
  });

  it("says whether each token can be bought, why each stock is in, and where the facts came from", async () => {
    const result = await createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      market: async () => [
        { symbol: "NVDAc", name: "NVIDIA Corporation", liquidity: 656_780 },
        { symbol: "TSLAc", name: "Tesla, Inc.", liquidity: 198_530 },
      ],
      client: () =>
        fakeSandworm({
          n1: line(backtest) + line(growth) + line(risk) + line(drawdown),
        }),
    }).run!(record, { sandwormToken: "t" });

    expect(
      result.tradability?.stocks.map(({ symbol, liquidity }) => [
        symbol,
        liquidity,
      ])
    ).toEqual([
      ["NVDAc", 656_780],
      ["TSLAc", 198_530],
    ]);
    expect(result.tradability?.text).toMatch(/\$199K or more/);
    expect(result.selection[0]).toMatchObject({
      symbol: "NVDAc",
      name: "NVIDIA Corporation",
    });
    expect(result.selection[0]?.text).toMatch(/\+35\.0% a year.*−37%/);
    expect(result.sources.map(({ name }) => name)).toEqual([
      "Yahoo Finance",
      "Sandworm",
      "base.org",
    ]);
    expect(result.charts.map(({ kind }) => kind)).toEqual(["growth", "drop"]);
  });

  it("calls a gap too small to matter a match, not a win", async () => {
    const producer = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () =>
        fakeSandworm({
          n1:
            line({ ...backtest, cagr: 0.168 }) +
            line(growth) +
            line(risk) +
            line(drawdown),
        }),
    });
    const result = await producer.run!(record, { sandwormToken: "t" });
    expect(result.verdict?.label).toBe("No clear edge over the S&P 500");
    expect(result.checks[0]?.text).toMatch(/^About the same as/);
  });

  it("says it is behind when it didn't beat the market", async () => {
    const producer = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () =>
        fakeSandworm({
          n1:
            line({ ...backtest, cagr: 0.05 }) +
            line(growth) +
            line(risk) +
            line(drawdown),
        }),
    });
    expect(
      (await producer.run!(record, { sandwormToken: "t" })).verdict?.tone
    ).toBe("bad");
  });

  it("fails, rather than make a result with a hole in it, when a notebook printed nothing or a cell failed", async () => {
    const silent = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () => fakeSandworm({ n1: line(backtest) }),
    });
    await expect(silent.run!(record, { sandwormToken: "t" })).rejects.toThrow(
      /didn't print/
    );

    const broken: TemplateClient = {
      ...fakeSandworm({}),
      run: async () => [{ id: "x", state: "error", error: "NameError: nope" }],
    };
    const failing = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
      client: () => broken,
    });
    await expect(failing.run!(record, { sandwormToken: "t" })).rejects.toThrow(
      /NameError/
    );
  });

  it("asks them to sign in again when there is no Sandworm token", async () => {
    const producer = createSandwormProducer({
      baseUrl: "https://x/api",
      getPrices,
    });
    await expect(producer.run!(record, {})).rejects.toBeInstanceOf(
      SandwormError
    );
  });
});

describe("the Sandworm client", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

  it("works as the person: their token as the cookie, the notebook made, titled, filled and run", async () => {
    const calls: { url: string; cookie: string }[] = [];
    const send = (async (url: string, init?: RequestInit) => {
      calls.push({
        url: String(url),
        cookie: (init?.headers as Record<string, string>).Cookie ?? "",
      });
      if (String(url).endsWith("/graphql")) {
        const { query } = JSON.parse(String(init?.body)) as { query: string };
        return json({
          data: query.includes("getPersonalWorkspace")
            ? { getPersonalWorkspace: { id: "ws" } }
            : { createDocument: { id: "doc" } },
        });
      }
      if (String(url).endsWith("/blocks"))
        return json({ blocks: [{ id: "c1", kind: "python" }] });
      if (String(url).endsWith("/title")) return json({});
      return json({
        status: "finished",
        cells: [{ id: "c1", state: "success" }],
      });
    }) as typeof fetch;
    const client = createSandwormClient({
      baseUrl: "https://api.example.com/api/",
      token: "secret",
      fetch: send,
    });

    expect(await client.workspaceId()).toBe("ws");
    const notebook = await client.createNotebook("ws", "Title");
    expect(notebook.url).toMatch(
      /\/workspace\/ws\/documents\/doc\/notebook\/edit$/
    );
    await client.addCells("ws", "doc", [
      { type: "python", title: "t", content: "print(1)" },
    ]);
    expect(await client.run("ws", "doc", ["c1"])).toEqual([
      { id: "c1", state: "success" },
    ]);

    expect(calls.every(({ cookie }) => cookie === "access_token=secret")).toBe(
      true
    );
    expect(calls[0]?.url).toBe("https://api.example.com/api/graphql");
  });

  it("says to sign in again when Sandworm no longer knows the token, and gives up on a run that never ends", async () => {
    const expired = createSandwormClient({
      baseUrl: "https://x/api",
      token: "old",
      fetch: async () => json({}, 401),
    });
    await expect(expired.workspaceId()).rejects.toThrow(
      /Connect Sandworm again/
    );

    const stuck = createSandwormClient({
      baseUrl: "https://x/api",
      token: "t",
      fetch: async () => json({ status: "running", cells: [] }),
    });
    await expect(stuck.run("ws", "doc", ["c"], 2)).rejects.toThrow(/too long/);
  });
});
