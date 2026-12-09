import type { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import type { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import {
  buildBacktest,
  buildBacktestList,
  findShownRun,
} from "@/features/strategies/versions/backtest-runs";

const version = (number: number, symbols: string[]): StrategyVersion =>
  ({
    strategyId: "s",
    version: number,
    rules: [{ type: "budget", amount: 500 }],
    spec: {
      name: "S",
      schedule: "monthly",
      root: {
        type: "group",
        weighting: "equal",
        children: symbols.map(symbol => ({ node: { type: "asset", symbol } })),
      },
    },
  }) as unknown as StrategyVersion;

// A finished backtest of a rules version, started on the given day, with its own notebook
const run = (id: string, rulesVersion: number, day: number): ResearchRun =>
  ({
    id,
    version: rulesVersion,
    status: "ready",
    error: null,
    startedAt: new Date(`2026-12-0${day}T10:00:00.000Z`),
    finishedAt: new Date(`2026-12-0${day}T10:05:00.000Z`),
    report: { verdict: "ok" },
    orders: [],
    result: {
      headline: `Run ${id}`,
      summary: "",
      verdict: { tone: "good", label: "Edge" },
      metrics: [],
      notebook: { url: `https://sandworm.test/${id}`, title: "Backtest" },
    },
  }) as unknown as ResearchRun;

describe("a strategy's backtests", () => {
  const versions = [version(1, ["NVDAc"]), version(2, ["NVDAc", "AMDc"])];
  // Two runs of the first rules and one of the second, given out of order as a query might
  const runs = [run("c", 2, 3), run("a", 1, 1), run("b", 1, 2)];

  it("keeps every run, numbered in the order they ran, newest first", () => {
    const list = buildBacktestList(runs, versions);

    expect(list.map(({ id, number }) => [id, number])).toEqual([
      ["c", 3],
      ["b", 2],
      ["a", 1],
    ]);
  });

  it("gives each run its own notebook and the rules and stocks it tested", () => {
    const [, second] = buildBacktestList(runs, versions);

    expect(second).toMatchObject({
      version: 1,
      notebookUrl: "https://sandworm.test/b",
      stocks: ["NVDAc"],
      rules: [expect.stringContaining("500")],
    });
  });

  it("shows the latest run of the rules version the strategy is on", () => {
    expect(findShownRun(runs, 1)?.id).toBe("b");
    expect(findShownRun(runs, 2)?.id).toBe("c");
    expect(findShownRun(runs, 3)).toBeUndefined();
  });

  it("marks the one shown", () => {
    const list = buildBacktestList(runs, versions, "b");

    expect(list.filter(each => each.isShown).map(each => each.id)).toEqual([
      "b",
    ]);
  });

  it("reads an earlier run whole, as it was", () => {
    const first = buildBacktest(runs, versions, "a");

    expect(first).toMatchObject({
      number: 1,
      result: { headline: "Run a" },
      report: { verdict: "ok" },
    });
    expect(buildBacktest(runs, versions, "missing")).toBeUndefined();
  });
});
