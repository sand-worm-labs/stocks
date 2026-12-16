import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { BRIEF, market } from "../../../support/pipeline-fixtures";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import type { ReadAccounts } from "@/features/playbook/read-shares";
import type { ResearchResult } from "@/features/research/research-result";
import { StoreConflict } from "@/features/strategies/lifecycle/store-conflict";
import { MemoryStore as FileStore } from "../../../support/memory-store";

import { toPortfolio } from "@/features/strategies/lifecycle/to-portfolio";
import {
  createStrategyService,
  fill,
  INTERRUPTED,
  RESEARCH_DEADLINE_MS,
  RESEARCH_MS,
  TRASH_DAYS,
  StrategyConflict,
  StrategyError,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { AgentStep } from "@/features/research/types/agent-step.types";
import type {
  StrategyRecord,
  StrategyStore,
} from "@/features/strategies/types/strategy-record";

let service: StrategyService;
let store: FileStore;
let counter = 0;
let clock = new Date("2026-11-24T10:00:00.000Z");
const later = (ms: number) => (clock = new Date(clock.getTime() + ms));

beforeEach(async () => {
  clock = new Date("2026-11-24T10:00:00.000Z");
  store = new FileStore(
    join(await mkdtemp(join(tmpdir(), "strategies-")), "s.json")
  );
  service = createStrategyService({
    store,
    pipeline: createLocalPipeline(reportMockData[1]),
    market: async () => market,
    now: () => clock,
    random: () => `t${++counter}`,
  });
});

const ready = async (owner = "u1") => {
  const draft = await service.create(owner, BRIEF);
  await service.confirmRules(owner, draft.id);
  return service.finishResearch(owner, draft.id);
};

describe("creating a strategy", () => {
  it("keeps the idea as typed and starts a draft waiting for its rules to be confirmed", async () => {
    const record = await service.create("u1", `  ${BRIEF}  `);
    expect(record).toMatchObject({
      ownerId: "u1",
      brief: BRIEF,
      status: "draft",
      stage: "rules",
      name: "Robotics, capped at 20%",
      budget: 500,
    });
    expect(record.id).toMatch(/^robotics-capped-at-20-t\d+$/);
    expect(record.rules.length).toBeGreaterThan(3);
    expect(await store.get(record.id)).toEqual(record);
  });

  it("refuses an idea that is empty, unreadable, or can't be done, with a reason", async () => {
    await expect(service.create("u1", "   ")).rejects.toMatchObject({
      status: 400,
    });
    await expect(service.create("u1", "asdf qwer zxcv")).rejects.toMatchObject({
      status: 422,
    });
    await expect(
      service.create("u1", "Turn 100 USDC into 1,000,000 USDC in a week")
    ).rejects.toMatchObject({
      status: 422,
    });
    await expect(service.create("u1", "x".repeat(2001))).rejects.toMatchObject({
      status: 400,
    });
    expect(await store.list("u1")).toEqual([]);
  });

  it("is shown to the pages as a draft, in its owner's words", async () => {
    const portfolio = toPortfolio(await service.create("u1", BRIEF));
    expect(portfolio).toMatchObject({
      status: "draft",
      stage: "rules",
      brief: BRIEF,
      holdings: [],
      series: [],
    });
    expect(portfolio.note).toBeTruthy();
  });
});

describe("renaming", () => {
  it("changes the name, in the record and in the strategy, tidied and kept short", async () => {
    const { id } = await service.create("u1", BRIEF);
    const renamed = await service.rename(
      "u1",
      id,
      `   My   robotics ${"x".repeat(80)}`
    );
    expect(renamed.name.startsWith("My robotics x")).toBe(true);
    expect(renamed.name.length).toBeLessThanOrEqual(60);
    expect(renamed.strategy.name).toBe(renamed.name);
    await expect(service.rename("u1", id, "   ")).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe("the steps, in order", () => {
  it("won't confirm rules that have no budget: nothing is assumed for the person", async () => {
    const draft = await service.create("u1", "Some robotics stocks");
    expect(draft.rules).toEqual([]);
    await expect(service.confirmRules("u1", draft.id)).rejects.toMatchObject({
      status: 400,
    });

    await service.editRules("u1", draft.id, [{ type: "budget", amount: 300 }]);
    expect(await service.confirmRules("u1", draft.id)).toMatchObject({
      stage: "researching",
    });
  });

  it("confirms the rules, researches, then is ready, each once", async () => {
    const draft = await service.create("u1", BRIEF);
    const researching = await service.confirmRules("u1", draft.id);
    expect(researching).toMatchObject({ stage: "researching" });
    expect(researching.report?.preview).toBe(true);
    expect(researching.orders).toHaveLength(4);

    await expect(service.confirmRules("u1", draft.id)).rejects.toMatchObject({
      status: 409,
    });
    expect((await service.finishResearch("u1", draft.id)).stage).toBe("ready");
    expect((await service.finishResearch("u1", draft.id)).stage).toBe("ready");
  });

  it("does not research what has not had its rules confirmed", async () => {
    const draft = await service.create("u1", BRIEF);
    await expect(service.finishResearch("u1", draft.id)).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      service.goLive("u1", draft.id, 100, { mode: "testnet" })
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("research that runs for a while", () => {
  const started = async () => {
    const draft = await service.create("u1", BRIEF);
    return service.confirmRules("u1", draft.id);
  };

  it("has a start and an end, and says what has happened so far", async () => {
    const draft = await service.create("u1", BRIEF);
    expect(draft.events.map(({ kind }) => kind)).toEqual(["created"]);

    const record = await service.confirmRules("u1", draft.id);
    expect(record.research).toEqual({
      startedAt: "2026-11-24T10:00:00.000Z",
      readyAt: new Date(clock.getTime() + RESEARCH_MS).toISOString(),
      mode: "timed",
    });
    expect(record.events.map(({ kind }) => kind)).toEqual([
      "created",
      "researching",
    ]);
  });

  it("is tested over the period the idea asks for, unless another is chosen", async () => {
    const asked = await service.create(
      "u1",
      `${BRIEF} Test it on the last 90 days.`
    );
    const record = await service.confirmRules("u1", asked.id);
    expect(record.research?.settings).toEqual({ periodDays: 90 });

    const chosen = await service.create(
      "u1",
      `${BRIEF} Test it on the last 90 days.`
    );
    const kept = await service.confirmRules(
      "u1",
      chosen.id,
      {},
      { periodDays: 365 }
    );
    expect(kept.research?.settings).toEqual({ periodDays: 365 });
  });

  it("is left as it is until its time is up", async () => {
    const record = await started();
    later(RESEARCH_MS - 1000);
    expect(await service.settle(record)).toEqual(record);
    expect((await store.get(record.id))?.stage).toBe("researching");
  });

  it("finishes by itself once its time is up, and notes it, even though nobody was watching", async () => {
    const record = await started();
    later(RESEARCH_MS);
    const settled = await service.settle(record);
    expect(settled.stage).toBe("ready");
    expect(settled.events.at(-1)).toEqual({
      kind: "ready",
      at: clock.toISOString(),
    });
    const again = await service.settle((await store.get(record.id))!);
    expect(again.events.filter(({ kind }) => kind === "ready")).toHaveLength(1);
  });

  it("leaves a strategy that is not being researched alone", async () => {
    const draft = await service.create("u1", BRIEF);
    later(RESEARCH_MS * 2);
    expect(await service.settle(draft)).toEqual(draft);
  });

  it("can be ended early by the person, noted once", async () => {
    const record = await started();
    const done = await service.finishResearch("u1", record.id);
    expect(done.stage).toBe("ready");
    expect(done.events.filter(({ kind }) => kind === "ready")).toHaveLength(1);
    expect(
      (await service.finishResearch("u1", record.id)).events.filter(
        ({ kind }) => kind === "ready"
      )
    ).toHaveLength(1);
  });

  it("notes when it goes live", async () => {
    const record = await ready();
    const live = await service.goLive("u1", record.id, 400, {
      mode: "testnet",
    });
    expect(live.events.map(({ kind }) => kind)).toEqual([
      "created",
      "researching",
      "ready",
      "live",
    ]);
  });
});

describe("trading", () => {
  it("fills the plan: stocks at the plan's prices, the fee on top", () => {
    const { plan, holdings, total, fee } = fill(
      {
        orders: [
          { symbol: "A", spend: 100, receive: 2, impact: 0 },
          { symbol: "B", spend: 100, receive: 4, impact: 0 },
        ],
      },
      100
    );
    expect(plan).toBe(200);
    expect(holdings).toEqual([
      { symbol: "A", units: 1, entryPrice: 50, cost: 50, value: 50 },
      { symbol: "B", units: 2, entryPrice: 25, cost: 50, value: 50 },
    ]);
    expect(fee).toBeCloseTo(0.3);
    expect(total).toBeCloseTo(100.3);
  });

  it("goes live with the stocks it bought, and keeps how it was paid for", async () => {
    const record = await ready();
    const live = await service.goLive("u1", record.id, 400, {
      mode: "testnet",
    });
    expect(live).toMatchObject({
      status: "live",
      cash: 0,
      startedAt: "2026-11-24T10:00:00.000Z",
    });
    expect(live.holdings.map(({ symbol }) => symbol)).toEqual([
      "NVDAc",
      "AMZNc",
      "GOOGLc",
      "TSLAc",
    ]);
    expect(live.funding).toMatchObject({ mode: "testnet" });
    expect(live.funding?.amount).toBeCloseTo(400 * 1.003);
    expect(toPortfolio(live)).toMatchObject({
      status: "live",
      stage: undefined,
    });
  });

  it("buys less of each when less is spent, but never more than the plan", async () => {
    const record = await ready();
    const live = await service.goLive("u1", record.id, 200, {
      mode: "testnet",
    });
    expect(live.holdings.every(({ cost }) => cost === 50)).toBe(true);
    const second = await ready();
    await expect(
      service.goLive("u1", second.id, 401, { mode: "testnet" })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.goLive("u1", second.id, 0.5, { mode: "testnet" })
    ).rejects.toMatchObject({ status: 400 });
  });

  it("goes live only once", async () => {
    const record = await ready();
    await service.goLive("u1", record.id, 400, { mode: "testnet" });
    await expect(
      service.goLive("u1", record.id, 400, { mode: "testnet" })
    ).rejects.toMatchObject({ status: 409 });
  });

  it("keeps which wallet approved a strategy, and nothing it could be paid from", async () => {
    const record = await ready();
    const live = await service.goLive("u1", record.id, 400, {
      mode: "live",
      chainId: 84532,
      from: "0xabc",
    });
    expect(live.funding).toMatchObject({
      mode: "live",
      chainId: 84532,
      from: "0xabc",
    });
    expect(live.funding).not.toHaveProperty("txHash");
  });
});

describe("whose strategy it is", () => {
  it("is found only by its owner: to anyone else it does not exist", async () => {
    const { id } = await service.create("u1", BRIEF);
    for (const act of [
      () => service.getOwned("u2", id),
      () => service.rename("u2", id, "Mine now"),
      () => service.confirmRules("u2", id),
      () => service.finishResearch("u2", id),
      () => service.goLive("u2", id, 100, { mode: "testnet" }),
    ]) {
      await expect(act()).rejects.toBeInstanceOf(StrategyError);
      await expect(act()).rejects.toMatchObject({ status: 404 });
    }
    expect((await store.get(id))?.name).toBe("Robotics, capped at 20%");
    await expect(service.getOwned("u1", "nope")).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("research that is waited on", () => {
  const result: ResearchResult = {
    headline: "Holds up in a test",
    summary: "Example numbers.",
    metrics: [{ label: "Return", value: "+12%" }],
    charts: [
      {
        title: "Value",
        format: "multiple",
        series: [
          {
            name: "Strategy",
            points: [
              { label: "Jan", value: 1 },
              { label: "Feb", value: 1.1 },
            ],
          },
        ],
      },
    ],
    checks: [],
    holdings: [],
    steps: [],
    selection: [],
    sources: [],
    notebook: {
      title: "Research",
      url: "https://app.sandwormlab.xyz/workspace/w/documents/d/notebook/edit",
    },
    notes: [],
    testedWith: [],
    isExample: true,
  };

  const publish = jest.fn(async () => "https://app.sandworm.test/notebooks/x");
  const waiting = (run?: () => Promise<ResearchResult>) =>
    createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: { run },
      publish,
      market: async () => market,
      now: () => clock,
      random: () => `w${++counter}`,
    });

  it("publishes the notebook as the research comes in, and keeps the address anyone can read it at", async () => {
    const agent = waiting();
    const draft = await agent.create("u1", BRIEF);
    await agent.confirmRules("u1", draft.id, { submittedByAgent: true });

    const done = await agent.completeResearch("u1", draft.id, result);

    expect(publish).toHaveBeenLastCalledWith("u1", result.notebook.url);
    expect(done.research?.result?.notebook.publicUrl).toBe(
      "https://app.sandworm.test/notebooks/x"
    );

    publish.mockClear();
    await expect(
      agent.completeResearch("u1", draft.id, result)
    ).rejects.toMatchObject({ status: 409 });
    expect(publish).not.toHaveBeenCalled();
  });

  it("says what was asked of an outside run, and takes no one's word for what was chosen", async () => {
    const agent = waiting();
    const draft = await agent.create("u1", BRIEF);
    await agent.confirmRules(
      "u1",
      draft.id,
      { submittedByAgent: true },
      { periodDays: 90 }
    );

    const done = await agent.completeResearch("u1", draft.id, {
      ...result,
      testedWith: [{ label: "Loss limit", value: "Invented", by: "you" }],
      evidence: { rating: "holds-up", checks: [], caveat: "Invented" },
      scorecard: {
        asOf: "2026-01-01",
        stocks: [{ symbol: "NVDAc", score: 100, parts: {} }],
      },
    });

    // A rating is only ever one worked out here
    expect(done.research?.result?.evidence).toBeUndefined();
    expect(done.research?.result?.scorecard).toBeUndefined();
    const tested = done.research?.result?.testedWith;
    expect(tested).toContainEqual({
      label: "Period",
      value: "90 days",
      by: "you",
    });
    expect(tested?.map(({ value }) => value)).not.toContain("Invented");
  });

  it("keeps a research in one notebook: a step that links to another notebook is refused, and the blocks of the parts are kept", async () => {
    const agent = waiting();
    const draft = await agent.create("u1", BRIEF);
    await agent.confirmRules("u1", draft.id, { submittedByAgent: true });
    const other =
      "https://app.sandwormlab.xyz/workspace/w/documents/other/notebook/edit";

    const two = {
      ...result,
      steps: [
        { label: "Backtest", url: result.notebook.url },
        { label: "Risk", url: other },
      ],
    };
    await expect(agent.completeResearch("u1", draft.id, two)).rejects.toThrow(
      /researched in one notebook/
    );

    const one = {
      ...result,
      steps: [{ label: "Backtest", url: result.notebook.url }],
      blocks: { answer: "blk-1", risk: "blk-6" },
    };
    const done = await agent.completeResearch("u1", draft.id, one);
    expect(done.research?.result?.blocks).toEqual({
      answer: "blk-1",
      risk: "blk-6",
    });
  });

  describe("a name from whoever did the research", () => {
    const named = (name?: string) => ({
      ...result,
      ...(name !== undefined && { name }),
    });
    const researching = async () => {
      const agent = waiting();
      const draft = await agent.create("u1", BRIEF);
      await agent.confirmRules("u1", draft.id, { submittedByAgent: true });
      return { agent, draft };
    };

    it("replaces the name made from the idea, for the strategy and its design, and is not kept on the result", async () => {
      const { agent, draft } = await researching();
      const done = await agent.completeResearch(
        "u1",
        draft.id,
        named("  Four growth stocks aiming for 20%  ")
      );

      expect(done.name).toBe("Four growth stocks aiming for 20%");
      expect(done.strategy.name).toBe("Four growth stocks aiming for 20%");
      expect(done.research?.result).not.toHaveProperty("name");
    });

    it("never replaces a name the person chose", async () => {
      const { agent, draft } = await researching();
      await agent.rename("u1", draft.id, "My own name");
      const done = await agent.completeResearch(
        "u1",
        draft.id,
        named("A better name")
      );
      expect(done.name).toBe("My own name");
    });

    it("keeps the made-up name when there is no suggestion, and cuts one that is too long to what a name can be", async () => {
      const { agent, draft } = await researching();
      const before = draft.name;
      expect((await agent.completeResearch("u1", draft.id, named())).name).toBe(
        before
      );

      const other = await researching();
      await expect(
        other.agent.completeResearch(
          "u1",
          other.draft.id,
          named("x".repeat(80))
        )
      ).rejects.toThrow(/missing something or has something wrong/);
    });
  });

  it("refuses a block for a part the report doesn't have", async () => {
    const agent = waiting();
    const draft = await agent.create("u1", BRIEF);
    await agent.confirmRules("u1", draft.id, { submittedByAgent: true });
    await expect(
      agent.completeResearch("u1", draft.id, {
        ...result,
        blocks: { nonsense: "b" },
      })
    ).rejects.toThrow(/missing something or has something wrong/);
  });

  it("is not ended by the clock, only by its result", async () => {
    const agent = waiting();
    const draft = await agent.create("u1", BRIEF);
    const started = await agent.confirmRules("u1", draft.id);
    expect(started.research).toMatchObject({ mode: "waiting" });
    expect(started.research?.readyAt).toBeUndefined();

    later(RESEARCH_MS * 10);
    expect((await agent.settle(started)).stage).toBe("researching");
    expect((await agent.finishResearch("u1", draft.id)).stage).toBe(
      "researching"
    );

    const done = await agent.completeResearch("u1", draft.id, result);
    expect(done.stage).toBe("ready");
    expect(done.research?.result?.headline).toBe("Holds up in a test");
  });

  it("takes a result only from the owner, once, and only a whole one that links to Sandworm", async () => {
    const agent = waiting();
    const { id } = await agent.create("u1", BRIEF);
    await expect(
      agent.completeResearch("u1", id, result)
    ).rejects.toMatchObject({ status: 409 });
    await agent.confirmRules("u1", id);
    await expect(
      agent.completeResearch("u2", id, result)
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      agent.completeResearch("u1", id, { headline: "x" })
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      agent.completeResearch("u1", id, {
        ...result,
        notebook: { title: "x", url: "https://evil.example/n" },
      })
    ).rejects.toMatchObject({ status: 422 });
    await agent.completeResearch("u1", id, result);
    await expect(
      agent.completeResearch("u1", id, result)
    ).rejects.toMatchObject({ status: 409 });
  });

  it("does its own work when its producer can, and keeps what went wrong on the run", async () => {
    const works = waiting(async () => result);
    const a = await works.create("u1", BRIEF);
    await works.confirmRules("u1", a.id);
    await works.produce("u1", a.id, {});
    expect((await store.get(a.id))?.stage).toBe("ready");

    const fails = waiting(async () => {
      throw new Error("no credit");
    });
    const b = await fails.create("u1", BRIEF);
    await fails.confirmRules("u1", b.id);
    await fails.produce("u1", b.id, {});
    const failed = await store.get(b.id);
    expect(failed?.stage).toBe("researching");
    expect(failed?.research?.error).toMatch(/no credit/);
  });

  it("shows the person why a run stopped, and lets them start it again once", async () => {
    const { ResearchFailure } =
      await import("@/features/research/research-failure");
    let attempts = 0;
    const flaky = createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: {
        run: async () => {
          if (++attempts === 1)
            throw new ResearchFailure(
              "No price history for ANT (Yahoo answered 404)"
            );
          return result;
        },
      },
      market: async () => market,
      now: () => clock,
      random: () => `f${++counter}`,
    });
    const { id } = await flaky.create("u1", BRIEF);
    await flaky.confirmRules("u1", id, {}, { periodDays: 180 });
    await flaky.produce("u1", id, {});

    const stopped = await store.get(id);
    expect(stopped?.research?.error).toBe(
      "The research stopped: No price history for ANT (Yahoo answered 404)"
    );
    await expect(flaky.retryResearch("u1", "nobody")).rejects.toMatchObject({
      status: 404,
    });

    await flaky.retryResearch("u1", id);
    expect((await store.get(id))?.research?.error).toBeUndefined();
    // Tried again, it tests what was asked the first time
    expect((await store.get(id))?.research?.settings).toEqual({
      periodDays: 180,
    });
    await expect(flaky.retryResearch("u1", id)).rejects.toMatchObject({
      status: 409,
    });
    await flaky.produce("u1", id, {});
    expect((await store.get(id))?.stage).toBe("ready");
  });

  it("keeps what had been done when a run stops", async () => {
    const stops = createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: {
        run: async (_record, { progress }) => {
          await progress?.([{ label: "Read the idea", state: "done" }]);
          throw new Error("boom");
        },
      },
      market: async () => market,
      now: () => clock,
      random: () => `k${++counter}`,
    });
    const { id } = await stops.create("u1", BRIEF);
    await stops.confirmRules("u1", id);
    await stops.produce("u1", id, {});
    expect((await store.get(id))?.research?.progress).toEqual([
      { label: "Read the idea", state: "done" },
    ]);
  });

  it("lists what an agent from outside is being waited on for", async () => {
    const agent = waiting();
    const a = await agent.create("u1", BRIEF);
    await agent.create("u1", BRIEF);
    expect(await agent.waitingForResearch("u1")).toEqual([]);
    await agent.confirmRules("u1", a.id);
    expect((await agent.waitingForResearch("u1")).map(({ id }) => id)).toEqual([
      a.id,
    ]);
    expect(await agent.waitingForResearch("u2")).toEqual([]);
  });
});

describe("research that never comes back", () => {
  const withRunner = (runner?: "sandworm" | "agent") =>
    createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: { runner },
      market: async () => market,
      now: () => clock,
      random: () => `r${++counter}`,
    });

  const confirmed = async (runner?: "sandworm" | "agent") => {
    const steps = withRunner(runner);
    const draft = await steps.create("u1", BRIEF);
    await steps.confirmRules("u1", draft.id, { sandwormToken: "t" });
    return { steps, id: draft.id };
  };

  it("says who is doing the research, Sandworm unless it is an agent from outside", async () => {
    const { steps, id } = await confirmed("agent");
    expect((await steps.getOwned("u1", id)).research?.runner).toBe("agent");

    const other = await confirmed();
    expect((await other.steps.getOwned("u1", other.id)).research?.runner).toBe(
      "sandworm"
    );
  });

  it("stops a run that Sandworm does once it has gone far too long, so the person can try it again", async () => {
    const { steps, id } = await confirmed("sandworm");

    later(RESEARCH_DEADLINE_MS - 1000);
    expect(
      (await steps.finishResearch("u1", id)).research?.error
    ).toBeUndefined();

    later(2000);
    const stopped = await steps.finishResearch("u1", id);
    expect(stopped.stage).toBe("researching");
    expect(stopped.research?.error).toMatch(
      /taking much longer than it should/
    );

    const again = await steps.retryResearch("u1", id, { sandwormToken: "t" });
    expect(again.research).toMatchObject({
      mode: "waiting",
      runner: "sandworm",
    });
    expect(again.research?.error).toBeUndefined();
  });

  it("never stops an agent's run for taking long: an agent can be asked at any time", async () => {
    const { steps, id } = await confirmed("agent");
    later(RESEARCH_DEADLINE_MS * 5);
    expect(
      (await steps.finishResearch("u1", id)).research?.error
    ).toBeUndefined();
  });

  it("says a run was interrupted when the server that was doing it has restarted, and lets it be tried again", async () => {
    const { steps, id } = await confirmed("sandworm");
    const interrupted = await steps.interruptRun("u1", id);
    expect(interrupted.research?.error).toBe(INTERRUPTED);
    expect(
      (await steps.retryResearch("u1", id, { sandwormToken: "t" })).research
        ?.error
    ).toBeUndefined();
  });

  it("leaves alone what a restart did not stop: an agent's run, and a strategy that is not being researched", async () => {
    const agent = await confirmed("agent");
    expect(
      (await agent.steps.interruptRun("u1", agent.id)).research?.error
    ).toBeUndefined();

    const done = await ready();
    expect((await service.interruptRun("u1", done.id)).stage).toBe("ready");
  });
});

describe("closing, deleting and renaming a strategy", () => {
  const prices = async () => ({
    NVDAc: 100,
    TSLAc: 200,
    AMZNc: 50,
    GOOGLc: 150,
    AAPLc: 120,
    MSFTc: 300,
  });
  const make = () =>
    createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      prices,
      market: async () => market,
      now: () => clock,
      random: () => `x${++counter}`,
    });

  const trading = async () => {
    const steps = make();
    const draft = await steps.create("u1", BRIEF);
    await steps.confirmRules("u1", draft.id);
    await steps.finishResearch("u1", draft.id);
    await steps.goLive("u1", draft.id, 400, { mode: "testnet" });
    return { steps, id: draft.id };
  };
  const draft = async () => {
    const steps = make();
    return { steps, id: (await steps.create("u1", BRIEF)).id };
  };

  describe("closing", () => {
    it("sells everything at today's prices and takes the cash out, so nothing is left in it", async () => {
      const { steps, id } = await trading();
      later(60_000);
      const { record, lines, takenOut } = await steps.close("u1", id);

      expect(
        lines.filter(({ kind }) => kind === "sell").length
      ).toBeGreaterThan(0);
      expect(lines.at(-1)).toMatchObject({ kind: "withdraw" });
      expect(takenOut).toBeGreaterThan(0);
      expect(record).toMatchObject({
        status: "closed",
        holdings: [],
        cash: 0,
        closedAt: clock.toISOString(),
      });
      expect(record.events.at(-1)).toMatchObject({ kind: "closed" });
      // What it did is kept: the ledger only ever grows
      expect(record.ledger!.length).toBeGreaterThan(lines.length);
    });

    it("is done once: a closed strategy takes no more money and can't be closed again", async () => {
      const { steps, id } = await trading();
      await steps.close("u1", id);

      await expect(steps.close("u1", id)).rejects.toThrow(/is closed/);
      await expect(steps.addFunds("u1", id, 50)).rejects.toThrow(/is closed/);
      await expect(steps.sell("u1", id, { share: 1 })).rejects.toThrow(
        /is closed/
      );
    });

    it("is only for a strategy that is trading", async () => {
      const { steps, id } = await draft();
      await expect(steps.close("u1", id)).rejects.toThrow(/isn't trading yet/);
    });

    it("is the owner's alone", async () => {
      const { steps, id } = await trading();
      await expect(steps.close("u2", id)).rejects.toThrow(/wasn't found/);
    });
  });

  describe("deleting", () => {
    it("puts a strategy with no money in the trash, out of the list but kept", async () => {
      const { steps, id } = await draft();
      later(1000);
      const removed = await steps.remove("u1", id);

      expect(removed.deletedAt).toBe(clock.toISOString());
      expect(
        (await steps.list("u1")).map(({ id: each }) => each)
      ).not.toContain(id);
      expect(
        (await steps.listRemoved("u1")).map(({ id: each }) => each)
      ).toEqual([id]);
    });

    it("refuses a strategy that is trading, and says what it holds and what to do", async () => {
      const { steps, id } = await trading();
      await expect(steps.remove("u1", id)).rejects.toThrow(
        /still trading: it holds \d+ stocks? and [\d.]+ USDC in cash\. Close it first/
      );
    });

    it("lets a closed strategy go to the trash, and keeps its record of what it did", async () => {
      const { steps, id } = await trading();
      await steps.close("u1", id);
      await steps.remove("u1", id);
      const [kept] = await steps.listRemoved("u1");
      expect(kept).toMatchObject({ id, status: "closed" });
      expect(kept!.ledger!.length).toBeGreaterThan(3);
    });

    it("is not a strategy any step can work on while it is in the trash", async () => {
      const { steps, id } = await draft();
      await steps.remove("u1", id);
      await expect(steps.getOwned("u1", id)).rejects.toThrow(/wasn't found/);
      await expect(steps.rename("u1", id, "New name")).rejects.toThrow(
        /wasn't found/
      );
      await expect(steps.confirmRules("u1", id)).rejects.toThrow(
        /wasn't found/
      );
    });

    it("can be put back, exactly as it was", async () => {
      const { steps, id } = await draft();
      const before = await steps.getOwned("u1", id);
      await steps.remove("u1", id);
      const back = await steps.restore("u1", id);

      expect(back.deletedAt).toBeUndefined();
      expect(back).toMatchObject({
        name: before.name,
        brief: before.brief,
        rules: before.rules,
      });
      expect((await steps.list("u1")).map(({ id: each }) => each)).toContain(
        id
      );
    });

    it("only puts back what is in the trash, and only for its owner", async () => {
      const { steps, id } = await draft();
      await expect(steps.restore("u1", id)).rejects.toThrow(
        /isn't in the trash/
      );
      await steps.remove("u1", id);
      await expect(steps.restore("u2", id)).rejects.toThrow(
        /isn't in the trash/
      );
    });
  });

  describe("deleting for good", () => {
    it("removes it, with its record, when the person gives its name", async () => {
      const { steps, id } = await draft();
      const { name } = await steps.getOwned("u1", id);
      await steps.remove("u1", id);

      await steps.purge("u1", id, `  ${name} `);
      expect(await store.get(id)).toBeUndefined();
      expect(await steps.listRemoved("u1")).toEqual([]);
    });

    it("needs the right name, so it can't be done by a slip", async () => {
      const { steps, id } = await draft();
      await steps.remove("u1", id);
      await expect(steps.purge("u1", id, "wrong")).rejects.toThrow(
        /Type the strategy's name/
      );
      expect(await store.get(id)).toBeDefined();
    });

    it("is only for what is already in the trash", async () => {
      const { steps, id } = await draft();
      const { name } = await steps.getOwned("u1", id);
      await expect(steps.purge("u1", id, name)).rejects.toThrow(
        /isn't in the trash/
      );
    });

    it("happens by itself once a strategy has been in the trash for a month, and never sooner", async () => {
      const { steps, id } = await draft();
      await steps.remove("u1", id);
      const other = await draft();
      await other.steps.remove("u1", other.id);

      later((TRASH_DAYS - 1) * 24 * 3600 * 1000);
      expect(await steps.purgeExpired()).toBe(0);
      later(2 * 24 * 3600 * 1000);
      expect(await steps.purgeExpired()).toBe(2);
      expect(await store.get(id)).toBeUndefined();
    });
  });

  describe("renaming", () => {
    it("is allowed at every stage: a draft, a trading strategy and a closed one", async () => {
      const first = await draft();
      expect(
        (await first.steps.rename("u1", first.id, "  My   draft ")).name
      ).toBe("My draft");

      const { steps, id } = await trading();
      expect((await steps.rename("u1", id, "Big tech, steady")).name).toBe(
        "Big tech, steady"
      );
      await steps.close("u1", id);
      expect((await steps.rename("u1", id, "Big tech, closed")).name).toBe(
        "Big tech, closed"
      );
    });

    it("changes only the name: the id, the rules and the money stay as they were", async () => {
      const { steps, id } = await trading();
      const before = await steps.getOwned("u1", id);
      const after = await steps.rename("u1", id, "Another name");
      expect(after).toMatchObject({
        id,
        rules: before.rules,
        holdings: before.holdings,
        cash: before.cash,
      });
    });
  });
});

describe("moving a live strategy's money", () => {
  const prices = async () => ({
    NVDAc: 100,
    TSLAc: 200,
    AMZNc: 50,
    GOOGLc: 150,
    AAPLc: 120,
    MSFTc: 300,
  });
  const trading = async () => {
    const money = createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      prices,
      market: async () => market,
      now: () => clock,
      random: () => `m${++counter}`,
    });
    const draft = await money.create("u1", BRIEF);
    await money.confirmRules("u1", draft.id);
    await money.finishResearch("u1", draft.id);
    const live = await money.goLive("u1", draft.id, 400, { mode: "testnet" });
    return { money, id: draft.id, live };
  };

  it("records what was put in and what it bought, and the strategy holds more and keeps the fee", async () => {
    const { money, id, live } = await trading();
    const before = live.holdings.reduce((sum, { units }) => sum + units, 0);
    later(60_000);
    const { record, lines } = await money.addFunds("u1", id, 100);

    expect(lines[0]).toMatchObject({ kind: "deposit", usdc: 100 });
    expect(lines.slice(1).every(({ kind }) => kind === "buy")).toBe(true);
    expect(
      record.holdings.reduce((sum, { units }) => sum + units, 0)
    ).toBeGreaterThan(before);
    expect(record.cash).toBeGreaterThanOrEqual(0);
    expect((await store.get(id))?.ledger?.length).toBe(
      lines.length + live.holdings.length + 1
    );
  });

  it("sells at today's price, takes the fee off, and puts the money back as cash", async () => {
    const { money, id, live } = await trading();
    const [first] = live.holdings;
    const { record, lines } = await money.sell("u1", id, {
      symbols: [first!.symbol],
      share: 0.5,
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ kind: "sell", symbol: first!.symbol });
    expect(record.cash).toBeGreaterThan(0);
    expect(
      record.holdings.find(({ symbol }) => symbol === first!.symbol)?.units
    ).toBeCloseTo(first!.units / 2, 5);
  });

  it("takes out only cash, and says so when there isn't enough", async () => {
    const { money, id } = await trading();
    await expect(money.removeFunds("u1", id, 50)).rejects.toMatchObject({
      status: 400,
    });
    await money.sell("u1", id, { share: 1 });
    const { record } = await money.removeFunds("u1", id, 10);
    expect(record.holdings).toEqual([]);
    expect(record.cash).toBeGreaterThan(0);
  });

  it("moves nothing for a strategy that isn't trading, isn't the person's, or trades from a wallet", async () => {
    const { money, id } = await trading();
    await expect(money.addFunds("u2", id, 10)).rejects.toMatchObject({
      status: 404,
    });

    const draft = await money.create("u1", BRIEF);
    await expect(money.addFunds("u1", draft.id, 10)).rejects.toMatchObject({
      status: 409,
    });

    const wallet = await money.create("u1", BRIEF);
    await money.confirmRules("u1", wallet.id);
    await money.finishResearch("u1", wallet.id);
    await money.goLive("u1", wallet.id, 400, {
      mode: "live",
      from: "0xabc",
      chainId: 84532,
    });
    await expect(money.sell("u1", wallet.id, { share: 1 })).rejects.toThrow(
      /wallet/
    );
  });
});

// A store that lets another writer in just before the next saves: what happens when a progress write lands while a step is being made
function withRivals(inner: StrategyStore, rivals: () => number) {
  let rivalsLeft = rivals();
  const saves = { count: 0 };
  const racing: StrategyStore = {
    list: ownerId => inner.list(ownerId),
    get: id => inner.get(id),
    listRemoved: ownerId => inner.listRemoved(ownerId),
    removedBefore: cutoff => inner.removedBefore(cutoff),
    purge: id => inner.purge(id),
    dropUnfinishedRun: (id, startedAt) =>
      inner.dropUnfinishedRun(id, startedAt),
    countFinishedRuns: id => inner.countFinishedRuns(id),
    async save(record: StrategyRecord) {
      saves.count += 1;
      if (rivalsLeft > 0 && record.id) {
        rivalsLeft -= 1;
        const current = await inner.get(record.id);
        // The other writer saves first, so the revision this save was made from is no longer the latest
        if (current)
          await inner.save({ ...current, updatedAt: `rival-${rivalsLeft}` });
      }
      return inner.save(record);
    },
  };
  return { store: racing, saves };
}

describe("a strategy that changes while a step is being made", () => {
  const result: ResearchResult = {
    headline: "Holds up in a test",
    summary: "Example numbers.",
    metrics: [],
    charts: [],
    checks: [],
    holdings: [],
    steps: [],
    selection: [],
    sources: [],
    notebook: {
      title: "Research",
      url: "https://app.sandwormlab.xyz/workspace/w/documents/d/notebook/edit",
    },
    notes: [],
    testedWith: [],
    isExample: true,
  };

  const serviceWith = (
    kept: StrategyStore,
    producer?: {
      run?: (
        record: StrategyRecord,
        context: { progress?: (steps: AgentStep[]) => Promise<void> }
      ) => Promise<ResearchResult>;
    }
  ) =>
    createStrategyService({
      store: kept,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: producer ?? {},
      market: async () => market,
      now: () => clock,
      random: () => `c${++counter}`,
    });

  const waitingRecord = async () => {
    const waiting = serviceWith(store);
    const { id } = await waiting.create("u1", BRIEF);
    await waiting.confirmRules("u1", id);
    return id;
  };

  it("tells the person to try again, when it is their own step that was out of date", async () => {
    const id = await waitingRecord();
    const { store: racing } = withRivals(store, () => 1);

    const refused = await serviceWith(racing)
      .rename("u1", id, "A new name")
      .catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(StrategyConflict);
    expect(refused).toMatchObject({
      status: 409,
      message: expect.stringMatching(/Try again/),
    });
  });

  it("finishes the research from a fresh read when a progress write got in first", async () => {
    const id = await waitingRecord();
    const { store: racing, saves } = withRivals(store, () => 1);

    const done = await serviceWith(racing).completeResearch("u1", id, result);

    expect(done.stage).toBe("ready");
    expect(saves.count).toBe(2);
    expect((await store.get(id))?.research?.result?.headline).toBe(
      "Holds up in a test"
    );
  });

  it("gives up after three tries, so a strategy that keeps changing is not looped on", async () => {
    const id = await waitingRecord();
    const { store: racing, saves } = withRivals(store, () => 10);

    await expect(
      serviceWith(racing).completeResearch("u1", id, result)
    ).rejects.toBeInstanceOf(StrategyConflict);
    expect(saves.count).toBe(3);
    expect((await store.get(id))?.stage).toBe("researching");
  });

  it("checks the result before it touches the strategy", async () => {
    const id = await waitingRecord();
    const { store: racing, saves } = withRivals(store, () => 0);

    await expect(
      serviceWith(racing).completeResearch("u1", id, { headline: "x" })
    ).rejects.toMatchObject({ status: 422 });
    expect(saves.count).toBe(0);
  });

  it("shows the strategy as the other step left it, and does not fail, when it is looked at as research finishes", async () => {
    const stand = createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      market: async () => market,
      now: () => clock,
      random: () => `s${++counter}`,
    });
    const { id } = await stand.create("u1", BRIEF);
    await stand.confirmRules("u1", id);
    const record = (await store.get(id))!;

    // Time passes, and the look that would finish it races with another that did
    clock = new Date(clock.getTime() + RESEARCH_MS + 1000);
    const { store: racing } = withRivals(store, () => 1);
    const looked = await createStrategyService({
      store: racing,
      pipeline: createLocalPipeline(reportMockData[1]),
      market: async () => market,
      now: () => clock,
    }).settle(record);

    expect(looked.id).toBe(id);
  });

  it("drops a progress report that is behind what is kept, and keeps one that is ahead", async () => {
    const id = await waitingRecord();
    const steps = (done: number): AgentStep[] =>
      ["Read the idea", "Get prices", "Research", "Check", "Results"].map(
        (label, i) => ({ label, state: i < done ? "done" : "waiting" })
      );

    const run = async (
      _record: StrategyRecord,
      { progress }: { progress?: (steps: AgentStep[]) => Promise<void> }
    ) => {
      await progress?.(steps(3));
      await progress?.(steps(1));
      return result;
    };
    // Read what progress was kept after the second report, before the result comes in
    let keptAfterBehind: AgentStep[] | undefined;
    const watching: StrategyStore = {
      list: ownerId => store.list(ownerId),
      get: storeId => store.get(storeId),
      listRemoved: ownerId => store.listRemoved(ownerId),
      removedBefore: cutoff => store.removedBefore(cutoff),
      purge: storeId => store.purge(storeId),
      dropUnfinishedRun: (storeId, startedAt) =>
        store.dropUnfinishedRun(storeId, startedAt),
      countFinishedRuns: storeId => store.countFinishedRuns(storeId),
      async save(record) {
        if (record.stage === "ready")
          keptAfterBehind = (await store.get(id))?.research?.progress;
        return store.save(record);
      },
    };

    await serviceWith(watching, { run }).produce("u1", id, {});

    expect(
      keptAfterBehind?.filter(({ state }) => state === "done")
    ).toHaveLength(3);
  });

  it("does not make a record out of nothing: a conflict is only ever a store refusing a save", () => {
    expect(new StoreConflict().message).toMatch(/changed/);
  });
});

describe("versions", () => {
  it("edits rules of a strategy with nothing found yet in the same version", async () => {
    const draft = await service.create("u1", BRIEF);
    const edited = await service.editRules("u1", draft.id, [
      { type: "budget", amount: 300 },
    ]);
    expect(edited.version ?? 1).toBe(1);
  });

  it("moves a researched strategy on to its next version when its rules change, instead of losing what was found", async () => {
    const done = await ready();
    const changed = await service.editRules("u1", done.id, [
      { type: "budget", amount: 300 },
    ]);
    expect(changed).toMatchObject({ version: 2, stage: "rules" });
    expect(changed.research).toBeUndefined();
  });
});

describe("the notebook of a run", () => {
  const NOTEBOOK = "https://app.sandworm.test/workspace/w/documents/d";
  const publish = jest.fn(async () => "https://app.sandworm.test/notebooks/x");
  const stopping = () =>
    createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: {
        run: async (_record, { progress }) => {
          await progress?.([
            { label: "Backtest", state: "done", url: NOTEBOOK },
          ]);
          throw new Error("boom");
        },
      },
      publish,
      market: async () => market,
      now: () => clock,
      random: () => `p${++counter}`,
    });

  it("is published even when the run stops, so what was written can be read", async () => {
    const stops = stopping();
    const { id } = await stops.create("u1", BRIEF);
    await stops.confirmRules("u1", id);
    await stops.produce("u1", id, {});
    expect(publish).toHaveBeenCalledWith("u1", NOTEBOOK);
  });
});

describe("running a finished backtest again", () => {
  const finished = async () => {
    const record = await ready();
    later(RESEARCH_MS);
    return service.finishResearch("u1", record.id);
  };

  it("tests the same rules with the settings given now, and keeps the report and stocks", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.confirmRules("u1", draft.id, {}, { periodDays: 90 });
    later(RESEARCH_MS);
    const first = await service.finishResearch("u1", draft.id);
    later(1000);

    const again = await service.rerunBacktest(
      "u1",
      first.id,
      {},
      { rebalanceDays: 63 }
    );

    expect(again.stage).toBe("researching");
    // What is left out is the standard, not what the run before had
    expect(again.research?.settings).toEqual({ rebalanceDays: 63 });
    expect(again.research?.startedAt).not.toBe(first.research?.startedAt);
    expect(again.version).toBe(first.version);
    expect(again.report).toEqual(first.report);
    expect(again.orders).toEqual(first.orders);
  });

  it("is refused until there is a finished backtest, and while one is running", async () => {
    const draft = await service.create("u1", BRIEF);
    await expect(service.rerunBacktest("u1", draft.id)).rejects.toMatchObject({
      status: 409,
    });
    await service.confirmRules("u1", draft.id);
    await expect(service.rerunBacktest("u1", draft.id)).rejects.toMatchObject({
      status: 409,
    });
  });

  it("takes no rebalancing setting when the rules say when to buy", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.addRule("u1", draft.id, {
      type: "schedule",
      every: "month",
      day: 1,
    });
    await expect(
      service.confirmRules("u1", draft.id, {}, { rebalanceDays: 63 })
    ).rejects.toMatchObject({ status: 400 });
  });

  it("can't be set aside unless it stopped", async () => {
    const record = await finished();
    await expect(
      service.keepEarlierResult("u1", record.id)
    ).rejects.toMatchObject({ status: 409 });
    await service.rerunBacktest("u1", record.id);
    await expect(
      service.keepEarlierResult("u1", record.id)
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("a rerun that stops", () => {
  const result: ResearchResult = {
    headline: "The first result",
    summary: "Example numbers.",
    metrics: [],
    charts: [],
    checks: [],
    holdings: [],
    steps: [],
    selection: [],
    sources: [],
    notes: [],
    testedWith: [],
    isExample: false,
    notebook: {
      title: "Research",
      url: "https://app.sandwormlab.xyz/workspace/w/documents/d/notebook/edit",
    },
  };
  // Works the first time it is asked and fails after that
  const worksOnce = () => {
    let attempts = 0;
    return createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      producer: {
        run: async () => {
          if (++attempts > 1) throw new Error("boom");
          return result;
        },
      },
      market: async () => market,
      now: () => clock,
      random: () => `r${++counter}`,
    });
  };
  const stopped = async () => {
    const steps = worksOnce();
    const { id } = await steps.create("u1", BRIEF);
    await steps.confirmRules("u1", id);
    await steps.produce("u1", id, {});
    later(1000);
    await steps.rerunBacktest("u1", id, {}, { periodDays: 90 });
    await steps.produce("u1", id, {});
    return { steps, id };
  };

  it("can be set aside, which brings the earlier result back", async () => {
    const { steps, id } = await stopped();
    expect((await store.get(id))?.research?.error).toMatch(/stopped/);

    const kept = await steps.keepEarlierResult("u1", id);

    expect(kept.stage).toBe("ready");
    expect(kept.research?.error).toBeUndefined();
    expect(kept.research?.result).toBeDefined();
    expect(kept.research?.settings).toBeUndefined();
  });

  it("is let go when the rules change, so their version keeps its result", async () => {
    const { steps, id } = await stopped();
    const before = await store.get(id);
    await steps.addRule("u1", id, { type: "stop-loss", limit: 0.1 });
    const after = await store.get(id);
    expect(after?.version).not.toBe(before?.version);
    expect(after?.stage).toBe("rules");
  });
});

describe("buying a strategy whose rules split or rank", () => {
  // Every stock rises, each a little faster than the one before it in the market's list
  const closesOf = async (symbol: string) => {
    const rate =
      0.0005 * (1 + market.stocks.findIndex(one => one.symbol === symbol));
    return Array.from({ length: 300 }, (_, day) => 100 * (1 + rate) ** day);
  };
  const serviceWith = (
    closes: (symbol: string) => Promise<number[]>,
    accounts: ReadAccounts = async () => []
  ) =>
    createStrategyService({
      store,
      pipeline: createLocalPipeline(reportMockData[1]),
      market: async () => market,
      past: { closes, accounts },
      now: () => clock,
      random: () => `m${++counter}`,
    });
  const draftHolding = async (steps: StrategyService) => {
    const { id } = await steps.create("u1", BRIEF);
    return steps.addRule("u1", id, {
      type: "pick-top",
      by: "momentum",
      count: 1,
    });
  };

  it("orders only what the ranking picks", async () => {
    const steps = serviceWith(closesOf);
    const { id } = await draftHolding(steps);

    const confirmed = await steps.confirmRules("u1", id);

    expect(confirmed.orders).toHaveLength(1);
  });

  it("is refused, rather than bought in equal parts, when the prices can't be had", async () => {
    const steps = serviceWith(async () => []);
    const { id } = await draftHolding(steps);

    await expect(steps.confirmRules("u1", id)).rejects.toMatchObject({
      status: 503,
    });
  });

  it("is refused the same way when it ranks by company accounts that can't be had", async () => {
    const steps = serviceWith(closesOf);
    const { id } = await steps.create("u1", BRIEF);
    await steps.addRule("u1", id, {
      type: "pick-top",
      by: "quality",
      count: 1,
    });

    await expect(steps.confirmRules("u1", id)).rejects.toMatchObject({
      status: 503,
    });
  });
});
