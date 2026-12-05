import { Injectable, Logger } from "@nestjs/common";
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

// The name a run's message has in its strategy's chat
const toMilestoneId = (runStartedAt: string) => `sandworm-chat:${runStartedAt}`;

// The run a message of the chat is drawn as, when it is a run's
function runOf(row: AgentMessageRow | null) {
  const block = row?.blocks[0];
  return block?.type === "sandworm-run" ? block : undefined;
}

// What an agent does while it researches, kept as a message in the strategy's own chat, so the person can follow it from here. It is one
// message per run, added to as the run goes and settled when it ends.
@Injectable()
export class ResearchChatLogService {
  private readonly logger = new Logger(ResearchChatLogService.name);

  constructor(private readonly dataSource: DataSource) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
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
      milestone: toMilestoneId(runStartedAt),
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
    await this.settle(strategyId, toMilestoneId(runStartedAt), status);
  }

  /// Settles the runs of a strategy that are still shown as going, when whoever was running them is gone
  async stop(strategyId: string) {
    await this.settle(strategyId, Like(toMilestoneId("%")), "failed");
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

  private async write(
    ownerId: string,
    strategyId: string,
    { runStartedAt, status, notebookUrl, runner, parts }: ResearchChatLog
  ) {
    const shown = parts.filter(isShownPart);
    const blocks: AgentBlock[] = [
      { type: "sandworm-run", status, notebookUrl, runner, parts: shown },
    ];
    const milestone = toMilestoneId(runStartedAt);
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
