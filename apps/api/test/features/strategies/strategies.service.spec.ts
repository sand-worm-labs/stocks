import { ConflictException } from "@nestjs/common";
import { DataSource, EntityTarget } from "typeorm";

import { dataSourceOptions } from "@/infrastructure/database/data-source";

import { AgentMessageRow } from "@/features/agent/entities/agent-message.entity";
import { Activity } from "@/features/activity/entities/activity.entity";
import { LedgerEntry } from "@/features/strategies/entities/ledger-entry.entity";
import { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import { Strategy } from "@/features/strategies/entities/strategy.entity";
import { StrategiesService } from "@/features/strategies/strategies.service";
import { StrategyRecord } from "@/features/strategies/types/kept-record";
import { emptyTables } from "../../support/empty-tables";

const ME = "11111111-1111-4111-8111-111111111111";
const THEM = "22222222-2222-4222-8222-222222222222";
const PAID = 200.6;

const record = (
  id: string,
  ownerId = ME,
  extra: Partial<StrategyRecord> = {}
): StrategyRecord => ({
  id,
  ownerId,
  name: `Strategy ${id}`,
  brief: "Grow 500 USDC with robotics",
  status: "draft",
  stage: "rules",
  rules: [{ type: "budget", amount: 500 }],
  strategy: { name: "S", schedule: "monthly", root: { type: "cash" } },
  summary: [{ label: "Goal", value: "Growth" }],
  assumption: "",
  budget: 500,
  holdings: [],
  cash: 0,
  events: [{ kind: "created", at: "2026-11-24T10:00:00.000Z" }],
  createdAt: "2026-11-24T10:00:00.000Z",
  updatedAt: "2026-11-24T10:00:00.000Z",
  ...extra,
});

const live = (id: string, extra: Partial<StrategyRecord> = {}) =>
  record(id, ME, {
    status: "live",
    stage: "ready",
    holdings: [
      { symbol: "NVDAc", units: 2, entryPrice: 100, cost: 200, value: 200 },
    ],
    cash: 0,
    report: { verdict: "ok" },
    orders: [{ symbol: "NVDAc", side: "buy" }],
    funding: { mode: "testnet", amount: PAID },
    research: {
      startedAt: "2026-11-24T10:01:00.000Z",
      readyAt: "2026-11-24T10:01:45.000Z",
    },
    events: [
      { kind: "created", at: "2026-11-24T10:00:00.000Z" },
      { kind: "researching", at: "2026-11-24T10:01:00.000Z" },
      { kind: "ready", at: "2026-11-24T10:01:45.000Z" },
      { kind: "live", at: "2026-11-24T10:05:00.000Z" },
    ],
    startedAt: "2026-11-24T10:05:00.000Z",
    updatedAt: "2026-11-24T10:05:00.000Z",
    ...extra,
  });

// Runs against a real Postgres, so the tables are the ones the migrations make. Set TEST_DATABASE_URL to an empty database to run it.
const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("StrategiesService", () => {
  let dataSource: DataSource;
  let strategies: StrategiesService;

  beforeAll(async () => {
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url,
    }).initialize();
    strategies = new StrategiesService(dataSource);
  });
  afterAll(() => dataSource.destroy());
  beforeEach(() => emptyTables(dataSource));

  it("keeps what is saved, whole, and gives it back by id", async () => {
    const saved = record("a", ME, { startedAt: "2026-11-24T11:00:00.000Z" });
    await strategies.save(saved);
    expect(await strategies.get("a")).toEqual({
      ...saved,
      revision: 1,
      version: 1,
      latestVersion: 1,
      ledger: [],
    });
    expect(await strategies.get("missing")).toBeUndefined();
  });

  it("keeps the orders of a strategy made ready to buy without research, which has no run to keep them with", async () => {
    const orders = [{ symbol: "NVDAc", spend: 100, receive: 1, impact: 0.01 }];
    await strategies.save(record("a", ME, { stage: "ready", orders }));
    expect((await strategies.get("a"))?.orders).toEqual(orders);
  });

  it("replaces a record saved again under its id, and records each event once", async () => {
    await strategies.save(record("a"));
    await strategies.save(
      record("a", ME, {
        revision: 1,
        name: "Renamed",
        stage: "researching",
        updatedAt: "2026-11-24T12:00:00.000Z",
      })
    );
    const again = await strategies.get("a");
    expect(again).toMatchObject({
      name: "Renamed",
      stage: "researching",
      updatedAt: "2026-11-24T12:00:00.000Z",
    });
    expect(again?.events).toHaveLength(1);
  });

  it("lists only one person's strategies, newest first", async () => {
    await strategies.save(
      record("old", ME, { createdAt: "2026-11-01T10:00:00.000Z" })
    );
    await strategies.save(
      record("new", ME, { createdAt: "2026-11-20T10:00:00.000Z" })
    );
    await strategies.save(record("theirs", THEM));
    expect((await strategies.list(ME)).map(({ id }) => id)).toEqual([
      "new",
      "old",
    ]);
  });

  it("gives back a strategy that is trading: its stocks, what was paid in, and its research", async () => {
    const saved = live("a");
    await strategies.save(saved);
    const read = await strategies.get("a");
    expect(read).toMatchObject(saved);
    expect(read?.ledger?.map(({ kind }) => kind)).toEqual(["deposit", "buy"]);
  });

  describe("heldSymbols", () => {
    const holding = (symbol: string) => ({
      symbol,
      units: 1,
      entryPrice: 100,
      cost: 100,
      value: 100,
    });

    it("lists the symbols that strategies still alive hold, once each, and leaves out closed and deleted ones", async () => {
      await strategies.save(
        live("a", { holdings: [holding("NVDAc"), holding("AAPLc")] })
      );
      await strategies.save(live("b", { holdings: [holding("NVDAc")] }));
      await strategies.save(
        live("closed", {
          status: "closed",
          closedAt: "2026-11-25T09:00:00.000Z",
          holdings: [holding("TSLAc")],
        })
      );
      await strategies.save(
        live("deleted", {
          deletedAt: "2026-11-26T09:00:00.000Z",
          holdings: [holding("METAc")],
        })
      );

      expect(await strategies.listHeldSymbols()).toEqual(["AAPLc", "NVDAc"]);
    });

    it("lists nothing when no strategy holds anything", async () => {
      await strategies.save(record("a"));
      expect(await strategies.listHeldSymbols()).toEqual([]);
    });
  });

  it("adds to the ledger what a record has past what is kept, and holdings and cash follow", async () => {
    await strategies.save(live("a"));
    const kept = (await strategies.get("a"))!;
    const more = [
      ...(kept.ledger ?? []),
      { kind: "deposit" as const, usdc: 100, at: "2026-11-25T10:00:00.000Z" },
      {
        kind: "sell" as const,
        symbol: "NVDAc",
        units: -1,
        price: 120,
        usdc: 119.64,
        fee: 0.36,
        at: "2026-11-25T11:00:00.000Z",
      },
    ];
    await strategies.save({ ...kept, ledger: more });
    // Saving the same thing again adds nothing
    await strategies.save({ ...kept, revision: 2, ledger: more });

    const after = await strategies.get("a");
    expect(after?.ledger).toHaveLength(4);
    expect(after?.holdings).toMatchObject([{ symbol: "NVDAc", units: 1 }]);
    expect(after?.cash).toBeCloseTo(219.64, 2);
  });

  it("keeps a strategy bought from a wallet with the trades that were made, and the wallet and transaction of each", async () => {
    const receipt = {
      at: "2026-11-30T10:00:00.000Z",
      txHash: `0x${"ab".repeat(32)}`,
      chainId: 84532,
      wallet: `0x${"11".repeat(20)}`,
    };
    const ledger = [
      { kind: "deposit" as const, usdc: 100, fee: 0, ...receipt },
      {
        kind: "buy" as const,
        symbol: "NVDAc",
        units: 0.5,
        price: 200,
        usdc: -100,
        fee: 0.05,
        ...receipt,
      },
    ];
    // As it is when the first purchase starts it: kept as a draft before, with an empty ledger
    await strategies.save(record("a"));
    await strategies.save(
      live("a", { revision: 1, ledger, funding: { mode: "live", amount: 100 } })
    );

    const read = await strategies.get("a");
    expect(read?.ledger).toMatchObject(ledger);
    expect(read?.ledger).toHaveLength(2);
    expect(read?.funding).toMatchObject({
      mode: "live",
      amount: 100,
      chainId: 84532,
      from: receipt.wallet,
    });
    expect(read?.holdings).toMatchObject([{ symbol: "NVDAc", units: 0.5 }]);
    expect(read?.cash).toBe(0);
  });

  describe("revisions", () => {
    it("starts a new strategy at revision 1 and says so", async () => {
      expect(await strategies.save(record("a"))).toBe(1);
    });

    it("moves the revision on by one with each save, and says what it is now", async () => {
      await strategies.save(record("a"));
      expect(await strategies.save(record("a", ME, { revision: 1 }))).toBe(2);
      expect(await strategies.save(record("a", ME, { revision: 2 }))).toBe(3);
      expect((await strategies.get("a"))?.revision).toBe(3);
    });

    it("refuses a save made from a read that is out of date, and keeps what is there", async () => {
      await strategies.save(record("a"));
      await strategies.save(
        record("a", ME, { revision: 1, name: "First change" })
      );

      await expect(
        strategies.save(record("a", ME, { revision: 1, name: "Stale change" }))
      ).rejects.toBeInstanceOf(ConflictException);
      expect((await strategies.get("a"))?.name).toBe("First change");
    });

    it("refuses a save of a strategy that exists from a record that carries no revision", async () => {
      await strategies.save(record("a"));
      await expect(strategies.save(record("a"))).rejects.toBeInstanceOf(
        ConflictException
      );
    });

    it("lets only one of two saves made at the same moment from the same read through", async () => {
      await strategies.save(record("a"));
      const results = await Promise.allSettled([
        strategies.save(record("a", ME, { revision: 1, name: "One" })),
        strategies.save(record("a", ME, { revision: 1, name: "Two" })),
      ]);

      expect(
        results.filter(({ status }) => status === "fulfilled")
      ).toHaveLength(1);
      expect(
        results.filter(({ status }) => status === "rejected")
      ).toHaveLength(1);
      expect((await strategies.get("a"))?.revision).toBe(2);
    });

    it("keeps the revisions of different strategies apart", async () => {
      await strategies.save(record("a"));
      await strategies.save(record("b"));
      await strategies.save(record("a", ME, { revision: 1 }));
      expect((await strategies.get("b"))?.revision).toBe(1);
    });

    it("treats a strategy kept before revisions existed as revision 0", async () => {
      await strategies.save(record("a"));
      await dataSource.getRepository(Strategy).update("a", { revision: 0 });
      expect((await strategies.get("a"))?.revision).toBe(0);
      expect(await strategies.save(record("a", ME, { revision: 0 }))).toBe(1);
    });
  });

  describe("the trash", () => {
    const gone = (id: string, at: string) => record(id, ME, { deletedAt: at });

    it("keeps when a strategy was closed and when it was deleted, and gives them back", async () => {
      await strategies.save(
        live("a", {
          status: "closed",
          closedAt: "2026-11-25T09:00:00.000Z",
          deletedAt: "2026-11-26T09:00:00.000Z",
        })
      );
      const kept = await strategies.get("a");
      expect(kept).toMatchObject({
        status: "closed",
        closedAt: "2026-11-25T09:00:00.000Z",
        deletedAt: "2026-11-26T09:00:00.000Z",
      });
    });

    it("keeps what is deleted out of the list, and lists it as removed, the latest first", async () => {
      await strategies.save(record("kept"));
      await strategies.save(gone("old", "2026-11-01T00:00:00.000Z"));
      await strategies.save(gone("new", "2026-11-20T00:00:00.000Z"));
      await strategies.save({
        ...record("theirs", THEM),
        deletedAt: "2026-11-21T00:00:00.000Z",
      });

      expect((await strategies.list(ME)).map(({ id }) => id)).toEqual(["kept"]);
      expect((await strategies.listRemoved(ME)).map(({ id }) => id)).toEqual([
        "new",
        "old",
      ]);
    });

    it("puts a strategy back when its deletion is taken away", async () => {
      await strategies.save(gone("a", "2026-11-20T00:00:00.000Z"));
      const deleted = (await strategies.get("a"))!;
      await strategies.save({ ...deleted, deletedAt: undefined });
      expect((await strategies.list(ME)).map(({ id }) => id)).toEqual(["a"]);
    });

    it("says what has been in the trash since before a day", async () => {
      await strategies.save(gone("old", "2026-10-01T00:00:00.000Z"));
      await strategies.save(gone("recent", "2026-11-25T00:00:00.000Z"));
      await strategies.save(record("kept"));
      expect(
        await strategies.findRemovedBefore(new Date("2026-11-01T00:00:00.000Z"))
      ).toEqual([{ id: "old", ownerId: ME }]);
    });

    it("deletes for good: the strategy, its ledger, its research, its chat and its activity all go", async () => {
      await strategies.save(
        live("a", { deletedAt: "2026-11-20T00:00:00.000Z" })
      );
      await dataSource.getRepository(AgentMessageRow).insert({
        strategyId: "a",
        ownerId: ME,
        author: "user",
        blocks: [],
      });
      const count = (entity: EntityTarget<{ strategyId: string }>) =>
        dataSource.getRepository(entity).countBy({ strategyId: "a" });
      expect(await count(Activity)).toBeGreaterThan(0);

      await strategies.purge("a");
      expect(await strategies.get("a")).toBeUndefined();
      for (const entity of [
        Activity,
        LedgerEntry,
        ResearchRun,
        StrategyVersion,
        AgentMessageRow,
      ])
        expect(await count(entity)).toBe(0);
    });

    it("leaves other strategies alone when one is deleted for good", async () => {
      await strategies.save(record("a"));
      await strategies.save(record("b"));
      await strategies.purge("a");
      expect((await strategies.list(ME)).map(({ id }) => id)).toEqual(["b"]);
    });
  });

  describe("research that is going on", () => {
    const researching = (
      id: string,
      research: NonNullable<StrategyRecord["research"]>
    ) =>
      record(id, ME, {
        status: "draft",
        stage: "researching",
        holdings: [],
        funding: undefined,
        research,
        events: [
          { kind: "created", at: "2026-11-24T10:00:00.000Z" },
          { kind: "researching", at: "2026-11-24T10:01:00.000Z" },
        ],
        startedAt: undefined,
      });
    const started = "2026-11-24T10:01:00.000Z";

    it("keeps who is doing a run, and gives it back", async () => {
      await strategies.save(
        researching("a", {
          startedAt: started,
          mode: "waiting",
          runner: "agent",
        })
      );
      await strategies.save(
        researching("b", {
          startedAt: started,
          mode: "waiting",
          runner: "sandworm",
        })
      );
      await strategies.save(
        researching("c", {
          startedAt: started,
          readyAt: "2026-11-24T10:01:45.000Z",
          mode: "timed",
        })
      );

      expect((await strategies.get("a"))?.research?.runner).toBe("agent");
      expect((await strategies.get("b"))?.research?.runner).toBe("sandworm");
      expect((await strategies.get("c"))?.research?.runner).toBeUndefined();
    });

    it("lists only the runs that Sandworm is doing from here and that haven't ended: what a restart leaves behind", async () => {
      await strategies.save(
        researching("agent", {
          startedAt: started,
          mode: "waiting",
          runner: "agent",
        })
      );
      await strategies.save(
        researching("going", {
          startedAt: started,
          mode: "waiting",
          runner: "sandworm",
        })
      );
      await strategies.save(
        researching("failed", {
          startedAt: started,
          mode: "waiting",
          runner: "sandworm",
          error: "It stopped",
        })
      );
      await strategies.save(
        researching("timed", {
          startedAt: started,
          readyAt: "2026-11-24T10:01:45.000Z",
          mode: "timed",
        })
      );
      await strategies.save(live("done"));

      expect(await strategies.findSandwormRunsInProgress()).toEqual([
        { id: "going", ownerId: ME },
      ]);
    });
  });

  it("drops an unfinished run of a strategy sent back to its rules on the same version", async () => {
    const researching = record("s-reopened", ME, {
      stage: "researching",
      research: { startedAt: "2026-11-24T10:01:00.000Z" },
    });
    const revision = await strategies.save(researching);

    await strategies.save({
      ...researching,
      revision,
      stage: "rules",
      research: undefined,
    });

    const kept = await strategies.get("s-reopened");
    expect(kept?.research).toBeUndefined();
    expect(kept?.version).toBe(1);
  });

  describe("running a backtest again", () => {
    const FIRST = "2026-11-24T10:01:00.000Z";
    const SECOND = "2026-11-24T11:00:00.000Z";
    const run = (startedAt: string, error?: string) => ({
      startedAt,
      mode: "waiting" as const,
      runner: "sandworm" as const,
      error,
    });
    // A finished run, then a second one that stopped
    const rerunThatStopped = async (id: string) => {
      const finished = record(id, ME, {
        stage: "ready",
        research: run(FIRST),
        updatedAt: "2026-11-24T10:05:00.000Z",
      });
      const revision = await strategies.save(finished);
      await strategies.save({
        ...finished,
        revision,
        stage: "researching",
        research: run(SECOND, "It stopped"),
      });
    };
    const readRuns = (strategyId: string) =>
      dataSource.manager.find(ResearchRun, {
        where: { strategyId },
        order: { startedAt: "ASC" },
      });

    it("keeps each run with the time it finished, whatever is saved later", async () => {
      const first = record("s-twice", ME, {
        stage: "ready",
        research: run(FIRST),
        updatedAt: "2026-11-24T10:05:00.000Z",
      });
      let revision = await strategies.save(first);
      const second = {
        ...first,
        research: run(SECOND),
        updatedAt: "2026-11-24T11:05:00.000Z",
      };
      revision = await strategies.save({ ...second, revision });
      await strategies.save({
        ...second,
        revision,
        updatedAt: "2026-11-25T09:00:00.000Z",
      });

      const runs = await readRuns("s-twice");
      expect(runs.map(({ finishedAt }) => finishedAt?.toISOString())).toEqual([
        "2026-11-24T10:05:00.000Z",
        "2026-11-24T11:05:00.000Z",
      ]);
    });

    it("counts only the runs that finished, each a variant that was tried", async () => {
      await rerunThatStopped("s-counted");

      expect(await strategies.countFinishedRuns("s-counted")).toBe(1);
    });

    it("lets a stopped run go when an earlier one finished, which then shows again", async () => {
      await rerunThatStopped("s-stopped");

      expect(await strategies.dropUnfinishedRun("s-stopped", SECOND)).toBe(
        true
      );

      const kept = await strategies.get("s-stopped");
      expect(kept?.research?.startedAt).toBe(FIRST);
    });

    it("never deletes a finished run, or the only run there is", async () => {
      await rerunThatStopped("s-kept");
      await strategies.save(
        record("s-only", ME, {
          stage: "researching",
          research: run(FIRST, "It stopped"),
        })
      );

      expect(await strategies.dropUnfinishedRun("s-kept", FIRST)).toBe(false);
      expect(await strategies.dropUnfinishedRun("s-only", FIRST)).toBe(false);
      expect(await readRuns("s-kept")).toHaveLength(2);
      expect(await readRuns("s-only")).toHaveLength(1);
    });
  });

  describe("versions", () => {
    const researched = record("s-v", ME, {
      stage: "ready",
      report: { verdict: "ok" } as StrategyRecord["report"],
      research: { startedAt: "2026-11-24T10:01:00.000Z" },
    });

    it("keeps the rules, backtest and report of a version when the strategy moves on to the next", async () => {
      const revision = await strategies.save(researched);

      await strategies.save({
        ...researched,
        revision,
        version: 2,
        stage: "rules",
        rules: [{ type: "budget", amount: 900 }],
        report: undefined,
        research: undefined,
      });

      const now = await strategies.get("s-v");
      expect(now).toMatchObject({ version: 2, latestVersion: 2 });
      expect(now?.research).toBeUndefined();
      expect(now?.rules).toEqual([{ type: "budget", amount: 900 }]);
      const first = await dataSource.manager.findOneByOrFail(StrategyVersion, {
        strategyId: "s-v",
        version: 1,
      });
      expect(first.rules).toEqual([{ type: "budget", amount: 500 }]);
      const runs = await dataSource.manager.findBy(ResearchRun, {
        strategyId: "s-v",
      });
      expect(runs.map(({ version, report }) => [version, report])).toEqual([
        [1, { verdict: "ok" }],
      ]);
    });

    it("saves a record that names no version as the version that is current", async () => {
      const revision = await strategies.save({ ...researched, version: 3 });

      await strategies.save({
        ...researched,
        version: undefined,
        revision,
        name: "Renamed",
      });

      const now = await strategies.get("s-v");
      expect(now).toMatchObject({ version: 3, name: "Renamed" });
    });
  });
});
