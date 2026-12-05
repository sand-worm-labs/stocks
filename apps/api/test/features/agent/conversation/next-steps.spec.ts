import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import {
  nextStepsOf,
  withNextSteps,
} from "@/features/agent/conversation/next-steps";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import { createStrategyService } from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { MemoryStore } from "../../../support/memory-store";
import { BRIEF, market } from "../../../support/pipeline-fixtures";

let drafted: StrategyRecord;

beforeAll(async () => {
  const folder = await mkdtemp(join(tmpdir(), "steps-"));
  const service = createStrategyService({
    store: new MemoryStore(join(folder, "s.json")),
    pipeline: createLocalPipeline(reportMockData[1]!),
    market: async () => market,
    random: () => "t1",
  });
  drafted = await service.create("u1", BRIEF);
});

const strategy = (changes: Partial<StrategyRecord> = {}) => ({
  ...drafted,
  ...changes,
});

const nothing = { hasResearch: false, hasReport: false };
const researched = { hasResearch: true, hasReport: false };
// Only that there is a result matters to the steps, not what is in it
const backtested = {
  research: { startedAt: "2026-12-01T00:00:00Z", result: {} },
} as unknown as Partial<StrategyRecord>;

describe("what is offered next", () => {
  it("is the research first, without pushing a backtest", () => {
    expect(nextStepsOf(strategy(), nothing)).toEqual(["Research these stocks"]);
  });

  it("is the backtest or the report once it is researched", () => {
    expect(nextStepsOf(strategy(), researched)).toEqual([
      "Run backtest",
      "Write the report",
    ]);
  });

  it("is the report once it is backtested, and the research if it was skipped", () => {
    const ready = strategy({ ...backtested, stage: "ready" });
    expect(nextStepsOf(ready, researched)).toEqual(["Write the report"]);
    expect(nextStepsOf(ready, nothing)).toEqual([
      "Research these stocks",
      "Write the report",
    ]);
  });

  it("is nothing once all of it is written", () => {
    const ready = strategy({ ...backtested, stage: "ready" });
    const all = { hasResearch: true, hasReport: true };
    expect(nextStepsOf(ready, all)).toEqual([]);
  });

  const stopped: [string, Partial<StrategyRecord>][] = [
    ["the backtest is running", { stage: "researching" }],
    ["it is trading", { status: "live" }],
    ["it has no budget yet", { rules: [] }],
  ];
  it.each(stopped)("is nothing while %s", (_, changes) => {
    expect(nextStepsOf(strategy(changes), nothing)).toEqual([]);
  });
});

describe("the steps beside what else was suggested", () => {
  it("come first, and are not said twice in other words", () => {
    const suggested = ["Run the backtest", "Who holds NVDA?"];
    expect(withNextSteps(["Run backtest"], suggested)).toEqual([
      "Run backtest",
      "Who holds NVDA?",
    ]);
  });

  it("leave a suggestion alone when its step is not offered", () => {
    const suggested = ["Run backtest"];
    expect(withNextSteps([], suggested)).toEqual(suggested);
  });
});
