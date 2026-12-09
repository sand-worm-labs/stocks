import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

import { ResearchRun } from "@/features/strategies/entities/research-run.entity";
import { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import { StrategyVersion } from "@/features/strategies/entities/strategy-version.entity";
import { Strategy } from "@/features/strategies/entities/strategy.entity";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";

import {
  buildBacktest,
  buildBacktestList,
  findShownRun,
} from "./backtest-runs";
import {
  buildVersions,
  explainCantUse,
  type Kept,
  stageOnUse,
} from "./version-card";

// Every version of a strategy, kept whole: its rules and stocks, its backtest and report, and its notebooks. Moving to another version
// only changes which one is current; nothing of any version is written over or deleted.
@Injectable()
export class StrategyVersions {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine
  ) {}

  /// The cards of every version of one of the person's strategies, newest first, and their shared Sources
  async list(ownerId: string, strategyId: string) {
    const record = await this.engine.steps.getOwned(ownerId, strategyId);
    const kept = await this.readKept(this.dataSource.manager, strategyId);
    const notebooks = await this.dataSource.manager.findBy(StrategyNotebook, {
      strategyId,
    });
    const current = record.version ?? 1;
    return buildVersions(kept, current, notebooks);
  }

  /// Makes an earlier (or later) version the current one, with its rules, stocks and results as they were
  async use(ownerId: string, strategyId: string, version: number) {
    await this.engine.steps.getOwned(ownerId, strategyId);
    await this.dataSource.transaction(async tx => {
      // Locked, so a change saved at the same moment is taken before or after this, never half of each
      const strategy = await tx.findOneOrFail(Strategy, {
        where: { id: strategyId },
        lock: { mode: "pessimistic_write" },
      });
      const kept = await this.readKept(tx, strategyId);
      const target = kept.find(each => each.version.version === version);
      const reason = explainCantUse(strategy, target);
      if (reason) throw new StrategyError(reason, 409);
      if (!target) return;

      await tx.update(Strategy, strategyId, {
        currentVersion: version,
        stage: stageOnUse(target),
        revision: strategy.revision + 1,
        updatedAt: new Date(),
      });
    });
    return this.list(ownerId, strategyId);
  }

  /// Every backtest of one of the person's strategies, newest first, each with its own notebook. None is ever written over.
  async listBacktests(ownerId: string, strategyId: string) {
    const record = await this.engine.steps.getOwned(ownerId, strategyId);
    const { runs, versions } = await this.readRuns(strategyId);
    const shown = findShownRun(runs, record.version ?? 1);
    return { backtests: buildBacktestList(runs, versions, shown?.id) };
  }

  /// One backtest whole, so an earlier one can be read in the Backtest and Report panels as it was
  async readBacktest(ownerId: string, strategyId: string, runId: string) {
    await this.engine.steps.getOwned(ownerId, strategyId);
    const { runs, versions } = await this.readRuns(strategyId);
    const backtest = buildBacktest(runs, versions, runId);
    if (!backtest) throw new StrategyError("There is no such backtest", 404);
    return backtest;
  }

  /// Every report, newest first: one for each backtest that finished, with the number, rules and version of the backtest it came from
  async listReports(ownerId: string, strategyId: string) {
    const { backtests } = await this.listBacktests(ownerId, strategyId);
    const reports = backtests.filter(each => each.state === "ready");
    return { reports };
  }

  /// One report whole, as its backtest left it
  async readReport(ownerId: string, strategyId: string, runId: string) {
    const backtest = await this.readBacktest(ownerId, strategyId, runId);
    if (backtest.state !== "ready")
      throw new StrategyError("That backtest has no report yet", 404);
    return backtest;
  }

  // Every run, with the versions of the rules they tested
  private async readRuns(strategyId: string) {
    const db = this.dataSource.manager;
    const [runs, versions] = await Promise.all([
      db.find(ResearchRun, { where: { strategyId } }),
      db.find(StrategyVersion, { where: { strategyId } }),
    ]);
    return { runs, versions };
  }

  private async readKept(
    db: DataSource["manager"],
    strategyId: string
  ): Promise<Kept[]> {
    const [versions, runs] = await Promise.all([
      db.find(StrategyVersion, {
        where: { strategyId },
        order: { version: "ASC" },
      }),
      db.find(ResearchRun, {
        where: { strategyId },
        order: { startedAt: "DESC" },
      }),
    ]);
    return versions.map(version => ({
      version,
      run: runs.find(run => run.version === version.version),
    }));
  }
}
