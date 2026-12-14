import { ConflictException, Injectable } from "@nestjs/common";
import { DataSource, EntityManager, In, IsNull, LessThan, Not } from "typeorm";

import { Profile } from "@/features/accounts/entities/profile.entity";
import { Activity } from "@/features/activity/entities/activity.entity";

import {
  ACTIVITY_KINDS,
  EVENT_OF_ACTIVITY,
  listEventActivity,
} from "@/features/activity/activity-of";
import { LedgerEntry } from "@/features/strategies/entities/ledger-entry.entity";
import { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import { Strategy } from "@/features/strategies/entities/strategy.entity";
import { TradeApproval } from "@/features/strategies/entities/trade-approval.entity";
import {
  sumDeposits,
  LedgerLine,
  buildOpeningLines,
  positionsOf,
} from "@/features/money/kept-ledger";
import { StrategyRecord } from "@/features/strategies/types/kept-record";

const toIsoText = (date: Date) => date.toISOString();

function group<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items)
    groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

// Keeps strategies. A strategy arrives as one record and is spread over the tables (the strategy, its version, the research run, the
// ledger, the approval a wallet signed, and its events as activity); it is put back together as one record when it is read.
@Injectable()
export class StrategiesService {
  constructor(private readonly dataSource: DataSource) {}

  /// What this person has, newest first. What is in the trash is not here: it is `listRemoved`.
  async list(ownerId: string) {
    const rows = await this.dataSource.manager.find(Strategy, {
      where: { ownerId, deletedAt: IsNull() },
      order: { createdAt: "DESC" },
    });
    return this.assemble(rows);
  }

  /// What this person has put in the trash, the most recently deleted first
  async listRemoved(ownerId: string) {
    const rows = await this.dataSource.manager.find(Strategy, {
      where: { ownerId, deletedAt: Not(IsNull()) },
      order: { deletedAt: "DESC" },
    });
    return this.assemble(rows);
  }

  /// The symbols that strategies still alive hold or have traded, once each. The test network's market maker keeps the pools of these live first.
  async listHeldSymbols(): Promise<string[]> {
    const rows = await this.dataSource.manager
      .createQueryBuilder(LedgerEntry, "ledger")
      .innerJoin("ledger.strategy", "strategy")
      .select("ledger.symbol", "symbol")
      .distinct(true)
      .where({
        symbol: Not(IsNull()),
        strategy: { deletedAt: IsNull(), closedAt: IsNull() },
      })
      .orderBy("ledger.symbol")
      .getRawMany<{ symbol: string }>();
    return rows.map(({ symbol }) => symbol);
  }

  /// The ids of what has been in the trash since before `cutoff`
  async findRemovedBefore(
    cutoff: Date
  ): Promise<{ id: string; ownerId: string }[]> {
    const rows = await this.dataSource.manager.find(Strategy, {
      where: { deletedAt: LessThan(cutoff) },
      select: { id: true, ownerId: true },
    });
    return rows.map(({ id, ownerId }) => ({ id, ownerId }));
  }

  /// Deletes a strategy for good, with everything that belongs to it: its versions, research, ledger, approval and chat go with it, and so
  /// does its activity, which would otherwise be left in the person's list with nothing to open.
  async purge(id: string) {
    await this.dataSource.transaction(async tx => {
      await tx.delete(Activity, { strategyId: id });
      await tx.delete(Strategy, { id });
    });
  }

  async get(id: string) {
    const row = await this.dataSource.manager.findOneBy(Strategy, { id });
    if (!row) return undefined;
    const [record] = await this.assemble([row]);
    return record;
  }

  /// The strategies whose research Sandworm is doing from this server and has not finished or failed. Such a run lives in this process, so
  /// when the server starts, whatever is listed was left behind by the one before it.
  async findSandwormRunsInProgress(): Promise<
    { id: string; ownerId: string }[]
  > {
    const unfinished = await this.dataSource.manager.find(ResearchRun, {
      where: {
        mode: "waiting",
        status: "running",
        source: "sandworm",
        error: IsNull(),
        result: IsNull(),
      },
      relations: { strategy: true },
    });
    // A strategy that has moved on to a newer version is no longer waiting for an older version's run
    const current = unfinished.filter(
      ({ version, strategy }) => version === strategy!.currentVersion
    );
    return current.map(({ strategy }) => ({
      id: strategy!.id,
      ownerId: strategy!.ownerId,
    }));
  }

  /// How many backtests of a strategy have finished, of any version: every one was a try, so a lead has to show more after each
  countFinishedRuns(strategyId: string): Promise<number> {
    return this.dataSource.manager.countBy(ResearchRun, {
      strategyId,
      status: "ready",
    });
  }

  /// Lets go of a run that never finished, when an earlier run of the same rules did, so that one shows again. A finished run is never
  /// deleted.
  async dropUnfinishedRun(strategyId: string, startedAt: string) {
    const db = this.dataSource.manager;
    const run = await db.findOne(ResearchRun, {
      where: { strategyId, startedAt: new Date(startedAt) },
    });
    if (!run || run.status === "ready") return false;
    const hasEarlier = await db.existsBy(ResearchRun, {
      strategyId,
      version: run.version,
      status: "ready",
      startedAt: LessThan(run.startedAt),
    });
    if (!hasEarlier) return false;
    await db.delete(ResearchRun, run.id);
    return true;
  }

  /// Keeps the record, and says which revision it now is. Refused (409) if the strategy has been saved since the revision the record carries,
  /// so a save made from an old read can't undo what came after.
  async save(record: StrategyRecord): Promise<number> {
    return this.dataSource.transaction(async tx => {
      await tx
        .createQueryBuilder()
        .insert()
        .into(Profile)
        .values({ userId: record.ownerId })
        .orIgnore()
        .execute();
      const current = await lockCurrent(tx, record);
      const revision = nextRevision(record, current);
      const version = record.version ?? current?.currentVersion ?? 1;
      await saveStrategy(tx, record, { revision, version });
      await saveResearch(tx, record, version);
      await openLedger(tx, record);
      await saveApproval(tx, record);
      await saveEvents(tx, record);
      return revision;
    });
  }

  // Strategies as records: everything that belongs to all of them is read at once, not strategy by strategy
  private async assemble(rows: Strategy[]): Promise<StrategyRecord[]> {
    if (rows.length === 0) return [];
    const strategyId = In(rows.map(({ id }) => id));
    const db = this.dataSource.manager;

    const [versions, runs, lines, approvals, events] = await Promise.all([
      db.find(StrategyVersion, { where: { strategyId } }),
      db.find(ResearchRun, {
        where: { strategyId },
        order: { startedAt: "DESC" },
      }),
      db.find(LedgerEntry, {
        where: { strategyId },
        order: { at: "ASC", id: "ASC" },
      }),
      db.find(TradeApproval, { where: { strategyId } }),
      db.find(Activity, {
        where: { strategyId, kind: In(ACTIVITY_KINDS) },
        order: { at: "ASC" },
      }),
    ]);
    const linesOf = group(lines, line => line.strategyId);
    const runsOf = group(runs, run => run.strategyId);
    const eventsOf = group(events, event => event.strategyId ?? "");

    return rows.map(row => {
      const version = versions.find(
        version =>
          version.strategyId === row.id &&
          version.version === row.currentVersion
      );
      if (!version)
        throw new Error(
          `Strategy ${row.id} has no version ${row.currentVersion}`
        );

      const run = runsOf
        .get(row.id)
        ?.find(run => run.version === row.currentVersion);
      const approval = approvals.find(
        approval => approval.strategyId === row.id
      );
      const entries = (linesOf.get(row.id) ?? []).map(
        ({
          kind,
          symbol,
          units,
          price,
          usdc,
          fee,
          at,
          txHash,
          chainId,
          wallet,
        }): LedgerLine => ({
          txHash: txHash ?? undefined,
          chainId: chainId ?? undefined,
          wallet: wallet ?? undefined,
          kind,
          symbol: symbol ?? undefined,
          units: units ?? undefined,
          price: price ?? undefined,
          usdc,
          fee,
          at,
        })
      );
      const { holdings, cash } = positionsOf(entries);
      // A strategy traded on the chain says which wallet and chain on each trade
      const traded = entries.find(line => line.wallet);

      return {
        id: row.id,
        revision: row.revision,
        version: row.currentVersion,
        latestVersion: Math.max(
          ...versions
            .filter(({ strategyId }) => strategyId === row.id)
            .map(({ version }) => version)
        ),
        ownerId: row.ownerId,
        name: row.name,
        brief: row.brief,
        status: row.status,
        stage: row.stage ?? "ready",
        rules: version.rules,
        strategy: version.spec,
        summary: version.summary,
        assumption: version.assumption,
        focus: version.focus ?? undefined,
        budget: version.budget,
        basedOn: row.basedOn ?? undefined,
        report: run?.report ?? undefined,
        orders: run?.orders ?? version.orders ?? undefined,
        holdings,
        cash,
        ledger: entries.map(({ at, ...line }) => ({
          ...line,
          at: toIsoText(at),
        })),
        funding: row.mode
          ? {
              mode: row.mode === "wallet" ? "live" : "testnet",
              amount: sumDeposits(entries),
              ...(traded && { chainId: traded.chainId, from: traded.wallet }),
              ...(approval && {
                chainId: approval.chainId,
                from: approval.wallet,
                approval: {
                  message: approval.message,
                  signature: approval.signature,
                  balance: approval.balanceSeen,
                  expiresAt: toIsoText(approval.expiresAt),
                },
              }),
            }
          : undefined,
        research: run && {
          startedAt: toIsoText(run.startedAt),
          readyAt: run.expectedAt ? toIsoText(run.expectedAt) : undefined,
          mode: run.mode ?? undefined,
          runner:
            run.mode === "waiting" && run.source !== "standin"
              ? run.source
              : undefined,
          settings: run.settings ?? undefined,
          result: run.result ?? undefined,
          error: run.error ?? undefined,
          progress: run.progress ?? undefined,
        },
        events: (eventsOf.get(row.id) ?? []).map(({ kind, at }) => ({
          kind: EVENT_OF_ACTIVITY[kind]!,
          at: toIsoText(at),
        })),
        createdAt: toIsoText(row.createdAt),
        updatedAt: toIsoText(row.updatedAt),
        startedAt: row.startedAt ? toIsoText(row.startedAt) : undefined,
        closedAt: row.closedAt ? toIsoText(row.closedAt) : undefined,
        deletedAt: row.deletedAt ? toIsoText(row.deletedAt) : undefined,
      } as StrategyRecord;
    });
  }
}

// The strategy as it is kept. The row is locked while it is read, so two saves of one strategy at once are taken one after the other, and
// the second sees what the first did.
const lockCurrent = (tx: EntityManager, record: StrategyRecord) =>
  tx.findOne(Strategy, {
    where: { id: record.id },
    lock: { mode: "pessimistic_write" },
  });

// The revision a record is saved as
function nextRevision(record: StrategyRecord, current: Strategy | null) {
  if (!current) return 1;
  if (record.revision !== current.revision)
    throw new ConflictException(
      "It changed while you were working on it. Load it again"
    );
  return current.revision + 1;
}

async function saveStrategy(
  tx: EntityManager,
  record: StrategyRecord,
  { revision, version }: { revision: number; version: number }
) {
  await tx.upsert(
    Strategy,
    {
      id: record.id,
      ownerId: record.ownerId,
      name: record.name,
      brief: record.brief,
      status: record.status,
      stage: record.stage,
      mode:
        record.funding &&
        (record.funding.mode === "live" ? "wallet" : "testnet"),
      currentVersion: version,
      revision,
      // Set once, with the strategy. A save from a copy of the record that has no such field leaves what is kept as it is.
      ...(record.basedOn && { basedOn: record.basedOn }),
      createdAt: new Date(record.createdAt),
      updatedAt: new Date(record.updatedAt),
      startedAt: record.startedAt ? new Date(record.startedAt) : null,
      closedAt: record.closedAt ? new Date(record.closedAt) : null,
      deletedAt: record.deletedAt ? new Date(record.deletedAt) : null,
    },
    ["id"]
  );
  await tx.upsert(
    StrategyVersion,
    {
      strategyId: record.id,
      version,
      rules: record.rules,
      spec: record.strategy,
      summary: record.summary,
      assumption: record.assumption,
      // Only a record that carries it sets it, so a save from a copy without the field (the web app's) keeps what is there
      ...(record.focus && { focus: record.focus }),
      budget: record.budget,
      // Without research there is no run to keep the orders with, and a strategy made ready to buy would lose them on the next read
      ...(!record.research &&
        !record.report && { orders: record.orders ?? null }),
    },
    ["strategyId", "version"]
  );
}

async function saveResearch(
  tx: EntityManager,
  record: StrategyRecord,
  version: number
) {
  // Only a run that never finished is let go. Every finished backtest is kept, of this version and of every other.
  if (!record.research && !record.report) {
    await tx.delete(ResearchRun, {
      strategyId: record.id,
      version,
      status: "running",
    });
    return;
  }
  const isReady = !(
    record.status === "draft" && record.stage === "researching"
  );
  const run = {
    source:
      record.research?.mode === "waiting"
        ? (record.research.runner ?? "sandworm")
        : ("standin" as const),
    mode: record.research?.mode ?? null,
    settings: record.research?.settings ?? null,
    result: record.research?.result ?? null,
    error: record.research?.error ?? null,
    progress: record.research?.progress ?? null,
    status: isReady ? ("ready" as const) : ("running" as const),
    startedAt: new Date(record.research?.startedAt ?? record.createdAt),
    expectedAt: record.research?.readyAt
      ? new Date(record.research.readyAt)
      : null,
    report: record.report ?? null,
    orders: record.orders ?? null,
  };

  // A run is known by when it started, so running the backtest again keeps the one before as it was, with its own notebook
  const existing = await tx.findOne(ResearchRun, {
    where: { strategyId: record.id, version, startedAt: run.startedAt },
  });
  // A run finishes once: a later save of the strategy, such as going live, leaves the time as it was
  const finishedAt = isReady
    ? (existing?.finishedAt ?? new Date(record.updatedAt))
    : null;
  if (existing)
    await tx.update(ResearchRun, existing.id, { ...run, finishedAt });
  else
    await tx.insert(ResearchRun, {
      strategyId: record.id,
      version,
      ...run,
      finishedAt,
    });
}

// The first time a strategy is live, its starting cash and stocks are written to the ledger. After that the ledger only grows: lines the
// record has past those already kept are added, and none already kept is ever changed.
async function openLedger(tx: EntityManager, record: StrategyRecord) {
  // A closed strategy has still done what it did: the sales that closed it are part of its ledger too
  const hasTraded = record.status === "live" || record.status === "closed";
  if (!hasTraded || !record.funding) return;

  const kept = await tx.countBy(LedgerEntry, { strategyId: record.id });
  // A strategy that starts with trades already made on the chain brings its own lines; any other opens with what it holds
  if (kept === 0 && !record.ledger?.length) {
    const at = new Date(record.startedAt ?? record.updatedAt);
    const lines = buildOpeningLines(record.holdings, record.funding.amount, at);
    await tx.insert(
      LedgerEntry,
      lines.map(line => ({ ...line, strategyId: record.id }))
    );
    return;
  }

  const fresh = (record.ledger ?? []).slice(kept);
  if (fresh.length === 0) return;
  await tx.insert(
    LedgerEntry,
    fresh.map(({ at, ...line }) => ({
      ...line,
      at: new Date(at),
      strategyId: record.id,
    }))
  );
}

async function saveApproval(tx: EntityManager, record: StrategyRecord) {
  const { funding } = record;
  if (!funding?.approval || !funding.from || funding.chainId === undefined)
    return;

  const { message, signature, balance, expiresAt } = funding.approval;
  await tx
    .createQueryBuilder()
    .insert()
    .into(TradeApproval)
    .values({
      strategyId: record.id,
      wallet: funding.from.toLowerCase(),
      chainId: funding.chainId,
      maxAmount: funding.amount,
      message,
      signature,
      balanceSeen: balance,
      expiresAt: new Date(expiresAt),
    })
    .orIgnore()
    .execute();
}

async function saveEvents(tx: EntityManager, record: StrategyRecord) {
  const done = await tx.find(Activity, {
    where: { strategyId: record.id, kind: In(ACTIVITY_KINDS) },
    select: { kind: true },
  });
  const known = new Set(done.map(({ kind }) => kind));

  const fresh = listEventActivity(record).filter(
    ({ kind }) => !known.has(kind)
  );
  if (fresh.length === 0) return;

  await tx.insert(
    Activity,
    fresh.map(({ kind, title, detail, at, action }) => ({
      userId: record.ownerId,
      strategyId: record.id,
      kind,
      title,
      detail,
      data: { action },
      at: new Date(at),
    }))
  );
}
