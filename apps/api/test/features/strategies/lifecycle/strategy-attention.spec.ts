import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import {
  findAttentionAcross,
  findAttention,
  summarizeStatus,
} from "@/features/strategies/lifecycle/strategy-attention";
import {
  createStrategyService,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { MemoryStore } from "../../../support/memory-store";
import { BRIEF, market } from "../../../support/pipeline-fixtures";

let service: StrategyService;

beforeEach(async () => {
  service = createStrategyService({
    store: new MemoryStore(
      join(await mkdtemp(join(tmpdir(), "attention-")), "s.json")
    ),
    pipeline: createLocalPipeline(reportMockData[1]!),
    market: async () => market,
    random: () => "t1",
  });
});

const stocks = market.stocks;

async function ready() {
  const created = await service.create("u1", BRIEF);
  await service.confirmRules("u1", created.id);
  return service.finishResearch("u1", created.id);
}

describe("what needs doing on a strategy", () => {
  it("says its rules are waiting while they have not been confirmed, and names the tool that confirms them", async () => {
    const draft = await service.create("u1", BRIEF);
    expect(findAttention(draft, stocks)).toEqual([
      expect.objectContaining({
        kind: "rules-to-confirm",
        tool: "confirm_rules",
      }),
    ]);
  });

  it("says it is ready to start once its research is done", async () => {
    expect(findAttention(await ready(), stocks)).toEqual([
      expect.objectContaining({
        kind: "ready-to-start",
        text: expect.stringMatching(/wallet signs/),
      }),
    ]);
  });

  it("says an agent is being waited on only when an agent is the one to do the research", async () => {
    const created = await service.create("u1", BRIEF);
    const researching = (
      research: StrategyRecord["research"]
    ): StrategyRecord => ({ ...created, stage: "researching", research });
    const startedAt = "2026-11-28T10:00:00Z";

    expect(
      findAttention(
        researching({ startedAt, mode: "waiting", runner: "agent" }),
        stocks
      )
    ).toEqual([
      expect.objectContaining({
        kind: "research-waiting",
        tool: "submit_research",
      }),
    ]);
    expect(
      findAttention(
        researching({ startedAt, mode: "waiting", runner: "sandworm" }),
        stocks
      )
    ).toEqual([]);
  });

  it("says a failed run can be tried again, with why it stopped", async () => {
    const created = await service.create("u1", BRIEF);
    const failed: StrategyRecord = {
      ...created,
      stage: "researching",
      research: {
        startedAt: "2026-11-28T10:00:00Z",
        mode: "waiting",
        runner: "sandworm",
        error: "The notebook failed",
      },
    };

    expect(findAttention(failed, stocks)).toEqual([
      expect.objectContaining({
        kind: "research-failed",
        tool: "retry_research",
        text: expect.stringContaining("The notebook failed"),
      }),
    ]);
  });

  it("says nothing about a strategy that is trading within its cap, or one that is closed", async () => {
    const live = await service.goLive("u1", (await ready()).id, 400, {
      mode: "testnet",
    });
    // Four stocks of a quarter each, so a cap of half is room to spare
    const roomy: StrategyRecord = {
      ...live,
      rules: live.rules.map(rule =>
        rule.type === "max-weight" ? { ...rule, limit: 0.5 } : rule
      ),
    };

    expect(
      findAttention(roomy, stocks).filter(({ kind }) => kind === "over-cap")
    ).toEqual([]);
    expect(findAttention({ ...live, status: "closed" }, stocks)).toEqual([]);
  });

  it("says a stock has grown past the cap on it, which nothing else would tell a person", async () => {
    const live = await service.goLive("u1", (await ready()).id, 400, {
      mode: "testnet",
    });
    // A cap of 1% that every stock it holds is over, whatever the prices are
    const capped: StrategyRecord = {
      ...live,
      rules: live.rules.map(rule =>
        rule.type === "max-weight" ? { ...rule, limit: 0.01 } : rule
      ),
    };

    const over = findAttention(capped, stocks).filter(
      ({ kind }) => kind === "over-cap"
    );
    expect(over.length).toBeGreaterThan(0);
    expect(over[0]?.text).toMatch(/over its 1(\.0)?% cap/);
    // A strategy on testnet can be put right from here; the tool that does it is named
    expect(over[0]?.tool).toBe("preview_rebalance");
  });

  it("does not point a strategy that trades from a wallet at a tool that cannot touch it", async () => {
    const live = await service.goLive("u1", (await ready()).id, 400, {
      mode: "testnet",
    });
    const wallet: StrategyRecord = {
      ...live,
      funding: { ...live.funding!, mode: "live" },
      rules: live.rules.map(rule =>
        rule.type === "max-weight" ? { ...rule, limit: 0.01 } : rule
      ),
    };
    expect(
      findAttention(wallet, stocks)
        .filter(({ kind }) => kind === "over-cap")
        .every(({ tool }) => tool === undefined)
    ).toBe(true);
  });

  it("says a revision whose research is done can be compared and switched to", async () => {
    const base = await ready();
    const revision: StrategyRecord = {
      ...base,
      id: "rev",
      stage: "ready",
      basedOn: {
        id: base.id,
        name: base.name,
        number: 2,
        changes: [],
        afterResults: false,
      },
    };
    expect(findAttention(revision, stocks)).toEqual([
      expect.objectContaining({
        kind: "revision-ready",
        tool: "compare_revision",
      }),
    ]);
  });

  it("says research that has gone stale while the strategy trades, and gives the tool that tests it again", async () => {
    const live = await service.goLive("u1", (await ready()).id, 400, {
      mode: "testnet",
    });
    const researched: StrategyRecord = {
      ...live,
      rules: live.rules.map(rule =>
        rule.type === "max-weight" ? { ...rule, limit: 0.5 } : rule
      ),
      research: {
        startedAt: "2026-01-01T00:00:00Z",
        mode: "waiting",
        runner: "agent",
        result: { headline: "h" } as never,
      },
      events: [{ kind: "ready", at: "2026-01-01T00:00:00Z" }],
    };

    const old = findAttention(
      researched,
      stocks,
      new Date("2026-03-01T00:00:00Z")
    );
    expect(old).toEqual([
      expect.objectContaining({
        kind: "stale-research",
        tool: "revise_strategy",
        text: expect.stringContaining("59 days"),
      }),
    ]);
    expect(
      findAttention(researched, stocks, new Date("2026-01-20T00:00:00Z"))
    ).toEqual([]);
  });
});

describe("a strategy in a few lines", () => {
  it("gives what a trading strategy is worth and how it is spread, as fractions, with no more than that", async () => {
    const live = await service.goLive("u1", (await ready()).id, 400, {
      mode: "testnet",
    });
    const status = summarizeStatus(live, stocks);

    expect(status).toMatchObject({
      id: live.id,
      status: "live",
      mode: "testnet",
    });
    expect(
      "standing" in status && status.standing.positions.length
    ).toBeGreaterThan(0);
    expect(
      "standing" in status &&
        Object.keys(status.standing.positions[0] ?? {}).sort()
    ).toEqual(["change", "symbol", "weight"]);
  });

  it("gives where the research has got to for a strategy that is not trading yet", async () => {
    const created = await service.create("u1", BRIEF);
    const running: StrategyRecord = {
      ...created,
      stage: "researching",
      research: {
        startedAt: "2026-11-28T10:00:00Z",
        mode: "waiting",
        runner: "sandworm",
        progress: [
          { label: "Read the idea", state: "done" },
          { label: "Backtest", state: "running" },
        ],
      },
    };

    expect(summarizeStatus(running, stocks)).toMatchObject({
      stage: "researching",
      research: { runner: "sandworm", step: "Backtest" },
    });
  });
});

describe("which strategies need something", () => {
  it("lists only the ones that do, counts the open ones, and leaves out closed strategies", async () => {
    const confirmed = await ready();
    // Made from the first, as the service's ids are all the same here
    const draft: StrategyRecord = {
      ...confirmed,
      id: "draft-one",
      status: "draft",
      stage: "rules",
    };
    const closed: StrategyRecord = {
      ...confirmed,
      id: "closed-one",
      status: "closed",
    };

    const { total, needing } = findAttentionAcross(
      [confirmed, draft, closed],
      stocks
    );

    expect(total).toBe(2);
    expect(needing.map(({ id }) => id).sort()).toEqual(
      [confirmed.id, draft.id].sort()
    );
    expect(needing.find(({ id }) => id === closed.id)).toBeUndefined();
  });
});
