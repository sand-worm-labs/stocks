import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { deployPaceWords } from "@/features/agent/conversation/deploy-pace";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import { createStrategyService } from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { MemoryStore } from "../../../support/memory-store";
import { BRIEF, market } from "../../../support/pipeline-fixtures";

let drafted: StrategyRecord;

beforeAll(async () => {
  const folder = await mkdtemp(join(tmpdir(), "pace-"));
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

describe("the way to deploying", () => {
  it("offers to make it ready before the sixth message, without doing it", () => {
    const words = deployPaceWords(strategy(), 2);
    expect(words).toContain("message 2");
    expect(words).toContain("only when they say yes");
  });

  it("makes it ready on the sixth message, unless they refused", () => {
    const words = deployPaceWords(strategy(), 6);
    expect(words).toContain("Call buy_without_research and then propose_trade");
    expect(words).toContain("said no");
  });

  it("does not push a second time", () => {
    expect(deployPaceWords(strategy(), 7)).toContain("Don't push");
  });

  it("asks for what is missing, and never fills it in", () => {
    const unset = strategy({ rules: [] });
    expect(deployPaceWords(unset, 1)).toContain("everything still missing");
    expect(deployPaceWords(unset, 6)).toContain(
      "ask only for the budget and stocks it still lacks"
    );
  });

  it("has the buy set up for them to confirm once it is ready", () => {
    const ready = strategy({ stage: "ready" });
    expect(deployPaceWords(ready, 3)).toContain("propose_trade");
  });

  const stopped: [string, Partial<StrategyRecord>][] = [
    ["the backtest is running", { stage: "researching" }],
    ["it has traded", { status: "live" }],
  ];
  it.each(stopped)("says nothing while %s", (_, changes) => {
    expect(deployPaceWords(strategy(changes), 6)).toBe("");
  });
});
