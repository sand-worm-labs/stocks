import { Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { DataSource, type FindOperator, Like } from "typeorm";

import { AgentMessageRow } from "@/features/agent/entities/agent-message.entity";
import type { AgentBlock } from "@/features/agent/types/agent-message.types";
import { isShownPart } from "@/features/research/shown-parts";
import {
  MOST_PARTS,
  type ResearchChatLog,
  type RunPart,
  type RunStatus,
} from "@/features/research/types/research-chat.types";

// Writes at most this often while the agent works. Every word it streams is an event, which is far more than a page that looks every few
// seconds needs.
const WRITE_EVERY_MS = 1000;

type Waiting = {
  ownerId: string;
  strategyId: string;
  timer: NodeJS.Timeout;
  latest?: ResearchChatLog;
};

// The name a run's message has in its strategy's chat
const milestoneOf = (runStartedAt: string) => `sandworm-chat:${runStartedAt}`;

// The run a message of the chat is drawn as, when it is a run's
function runOf(row: AgentMessageRow | null) {
  const block = row?.blocks[0];
  return block?.type === "sandworm-run" ? block : undefined;
}

// What Sandworm's agent does while it researches, kept as a message in the strategy's own chat, so the person can follow it from here as they
// would in Sandworm. It is one message per run, written as the run goes and settled when it ends.
@Injectable()
export class ResearchChatLogService implements OnApplicationShutdown {
  private readonly logger = new Logger(ResearchChatLogService.name);
  private readonly waiting = new Map<string, Waiting>();

  constructor(private readonly dataSource: DataSource) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  onApplicationShutdown() {
    for (const { timer } of this.waiting.values()) clearTimeout(timer);
  }

  /// A run's log as it stands. While it is going the writes are spaced out, the first at once and the last never lost; one that has ended is
  /// written at once.
  async keep(ownerId: string, strategyId: string, log: ResearchChatLog) {
    const key = `${strategyId}:${log.runStartedAt}`;
    const slot = this.waiting.get(key);

    if (log.status !== "running") {
      if (slot) clearTimeout(slot.timer);
      this.waiting.delete(key);
      return this.write(ownerId, strategyId, log);
    }
    if (slot) {
      slot.latest = log;
      return;
    }
    this.waiting.set(key, {
      ownerId,
      strategyId,
      timer: setTimeout(() => void this.flush(key), WRITE_EVERY_MS),
    });
    return this.write(ownerId, strategyId, log);
  }

  /// What an agent from outside tells of its work, added to the run's log: the steps go on the end, and the status and notebook are the latest said.
  /// Written at once, as an agent says little and each thing it says is worth seeing.
  async append(
    ownerId: string,
    strategyId: string,
    runStartedAt: string,
    told: {
      parts: RunPart[];
      status?: RunStatus;
      notebookUrl?: string;
      runner?: "sandworm" | "agent";
    }
  ) {
    const row = await this.messages.findOneBy({
      strategyId,
      milestone: milestoneOf(runStartedAt),
    });
    const before = runOf(row);
    await this.write(ownerId, strategyId, {
      runStartedAt,
      status: told.status ?? before?.status ?? "running",
      notebookUrl: told.notebookUrl ?? before?.notebookUrl,
      runner: told.runner ?? before?.runner,
      // What is kept is the latest of it, as a chat is read from the bottom
      parts: [...(before?.parts ?? []), ...told.parts].slice(-MOST_PARTS),
    });
  }

  /// Marks a run as over, when it has a log and is still shown as going
  async finish(strategyId: string, runStartedAt: string, status: RunStatus) {
    await this.settle(strategyId, milestoneOf(runStartedAt), status);
  }

  /// Settles the runs of a strategy that are still shown as going, when whoever was running them is gone
  async stop(strategyId: string) {
    await this.settle(strategyId, Like(milestoneOf("%")), "failed");
  }

  // Gives the runs found that are still going their final status. They are locked, so a write landing at the same time can't be half lost.
  private async settle(
    strategyId: string,
    milestone: string | FindOperator<string>,
    status: RunStatus
  ) {
    await this.dataSource.transaction(async tx => {
      const found = await tx.find(AgentMessageRow, {
        where: { strategyId, milestone },
        lock: { mode: "pessimistic_write" },
      });
      const going = found.filter(row => runOf(row)?.status === "running");
      for (const row of going) Object.assign(runOf(row)!, { status });
      await tx.save(going);
    });
  }

  private async flush(key: string) {
    const slot = this.waiting.get(key);
    this.waiting.delete(key);
    if (slot?.latest)
      await this.write(slot.ownerId, slot.strategyId, slot.latest);
  }

  private async write(
    ownerId: string,
    strategyId: string,
    { runStartedAt, status, notebookUrl, runner, parts }: ResearchChatLog
  ) {
    const shown = parts.filter(isShownPart);
    const blocks: AgentBlock[] = [
      { type: "sandworm-run", status, notebookUrl, runner, parts: shown },
    ];
    const milestone = milestoneOf(runStartedAt);
    try {
      await this.messages.manager.transaction(async tx => {
        const rows = tx.getRepository(AgentMessageRow);
        await rows
          .createQueryBuilder()
          .insert()
          .values({
            strategyId,
            ownerId,
            author: "agent",
            blocks,
            milestone,
            createdAt: new Date(runStartedAt),
          })
          .orIgnore()
          .execute();
        // A run already kept has only what it says replaced
        await rows.update({ strategyId, milestone }, { blocks });
      });
    } catch (error) {
      // The log is only for looking at: a strategy deleted while it runs, or a hiccup, must never stop the research
      this.logger.warn(
        `Could not keep the research log of ${strategyId}: ${error instanceof Error ? error.message : error}`
      );
    }
  }
}
