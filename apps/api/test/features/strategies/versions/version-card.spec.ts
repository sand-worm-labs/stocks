import type { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import type { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import type { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import { nextVersionOf } from "@/features/strategies/lifecycle/versions";
import {
  buildVersionCards,
  buildVersions,
  explainCantUse,
  stageOnUse,
} from "@/features/strategies/versions/version-card";

const spec = (...symbols: string[]) => ({
  name: "S",
  schedule: "monthly",
  root: {
    type: "group",
    weighting: "equal",
    children: symbols.map(symbol => ({ node: { type: "asset", symbol } })),
  },
});

const version = (
  number: number,
  symbols: string[],
  budget = 500
): StrategyVersion =>
  ({
    strategyId: "s",
    version: number,
    rules: [{ type: "budget", amount: budget }],
    spec: spec(...symbols),
    summary: [],
    assumption: "",
    focus: null,
    budget,
    createdAt: new Date(`2026-12-0${number}T10:00:00.000Z`),
  }) as unknown as StrategyVersion;

const finished = (number: number): ResearchRun =>
  ({
    version: number,
    status: "ready",
    error: null,
    report: { verdict: "ok" },
    result: {
      headline: "Beat the market",
      summary: "",
      verdict: { tone: "good", label: "Edge" },
      metrics: [{ label: "Return", value: "+12%" }],
      notebook: { url: "https://sandworm.test/n", title: "Backtest" },
    },
  }) as unknown as ResearchRun;

describe("a strategy's version cards", () => {
  const kept = [
    { version: version(1, ["NVDAc", "MRVLc"]), run: finished(1) },
    { version: version(2, ["NVDAc", "AMDc"], 900) },
  ];
  const notebooks = [
    { strategyId: "s", kind: "backtest", version: 1, url: "https://b1" },
    { strategyId: "s", kind: "research", version: 0, url: "https://r" },
  ] as StrategyNotebook[];

  it("lists the newest first and marks the current one", () => {
    const cards = buildVersionCards(kept, 2, notebooks);
    expect(cards.map(({ version, isCurrent }) => [version, isCurrent])).toEqual(
      [
        [2, true],
        [1, false],
      ]
    );
  });

  it("says what changed from the version before", () => {
    const [second] = buildVersionCards(kept, 2, notebooks);
    expect(second?.changes).toEqual({
      added: ["AMDc"],
      removed: ["MRVLc"],
      rules: [expect.stringContaining("900")],
    });
  });

  it("keeps what an earlier version's backtest found, and its notebook", () => {
    const [, first] = buildVersionCards(kept, 2, notebooks);
    expect(first).toMatchObject({
      backtest: "ready",
      hasReport: true,
      findings: {
        verdict: "Edge",
        metrics: [{ label: "Return", value: "+12%" }],
      },
      notebooks: { backtest: "https://b1" },
    });
  });
});

describe("going back to a version", () => {
  const draft = { status: "draft", stage: "rules", currentVersion: 2 };

  it("is allowed for a draft, to a version with results, and puts it back to ready", () => {
    const target = { version: version(1, ["NVDAc"]), run: finished(1) };
    expect(explainCantUse(draft, target)).toBeUndefined();
    expect(stageOnUse(target)).toBe("ready");
  });

  it("is refused once it trades, and to a version that never finished", () => {
    const target = { version: version(1, ["NVDAc"]), run: finished(1) };
    expect(explainCantUse({ ...draft, status: "live" }, target)).toMatch(
      /trading/
    );
    const unfinished = {
      version: version(1, ["NVDAc"]),
      run: { ...finished(1), status: "running", result: null } as ResearchRun,
    };
    expect(explainCantUse(draft, unfinished)).toMatch(/never finished/);
  });
});

describe("the number of a new version", () => {
  it("stays the same while nothing has been found", () => {
    expect(nextVersionOf({ version: 1 })).toBe(1);
  });

  it("comes after the newest, so going back and changing never writes over one", () => {
    const found = { research: { startedAt: "2026-12-01T00:00:00.000Z" } };
    expect(nextVersionOf({ version: 1, latestVersion: 2, ...found })).toBe(3);
  });
});

describe("a strategy's versions as a whole", () => {
  it("links the one Sources notebook every version shares", () => {
    const notebooks = [
      { strategyId: "s", kind: "sources", version: 0, url: "https://src" },
    ] as StrategyNotebook[];
    const kept = [{ version: version(1, ["NVDAc"]) }];
    expect(buildVersions(kept, 1, notebooks)).toMatchObject({
      current: 1,
      sources: "https://src",
    });
  });
});
