import { Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import { findNotebookAt } from "@/features/strategies/notebooks/notebook-at";
import type { NotebookKind } from "@/features/strategies/notebooks/notebook.constants";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import {
  FIRST_VERSION,
  versionOf,
} from "@/features/strategies/lifecycle/versions";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import type {
  ResearchRun,
  StrategyRecord,
} from "@/features/strategies/types/strategy-record";

import { findResearchNotebook } from "./conversation/research-notebook";
import { AgentMessageRow } from "./entities/agent-message.entity";

type Versioned = Pick<StrategyRecord, "research" | "version">;

// Which notebook an agent works in. A strategy from before it had a folder keeps the notebooks it already has.
@Injectable()
export class AgentNotebooks {
  private readonly logger = new Logger(AgentNotebooks.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly sandworm: SandwormApi,
    private readonly notebooks: StrategyNotebooks,
    private readonly publisher: NotebookPublisher
  ) {}

  /// The research notebook of the version the strategy is on, or nothing when that version has none yet
  async findResearchUrl(
    strategyId: string,
    { research: backtest, version }: Versioned
  ) {
    const kept = await this.notebooks.listRows(strategyId);
    const current = versionOf({ version });
    const research = kept.find(
      row => row.kind === "research" && row.version === current
    );
    if (research) return research.url;
    // Each later version starts its own research: only the first can have one that was told in the chat before there were folders
    if (current > FIRST_VERSION) return undefined;

    const rows = await this.dataSource.getRepository(AgentMessageRow).find({
      where: { strategyId, author: "agent" },
      order: { createdAt: "ASC", id: "ASC" },
    });
    const blocks = rows.flatMap(row => row.blocks);
    // The folder and its other notebooks are linked from the chat too, and none of them is the research
    const others = kept.map(({ url }) => url);
    return findResearchNotebook(blocks, backtest, others);
  }

  /// The strategy's notebook of this kind, made in its folder if it has none
  async open(ownerId: string, strategyId: string, kind: NotebookKind) {
    const record = await this.engine.steps.getOwned(ownerId, strategyId);
    const current = await this.findCurrentUrl(strategyId, kind, record);
    const found = current ? findNotebookAt(current) : undefined;
    if (found) return answerOf(found);

    const sandworm = await this.sandworm.as(ownerId);
    const made = await this.notebooks.open(sandworm, record, kind);
    return answerOf(made);
  }

  /// Publishes what has just been written. Only one of the strategy's own notebooks: an agent can reach all of the person's, and the
  /// rest stay private. Nothing waits on it.
  publishWritten(ownerId: string, strategyId: string, url: string) {
    const publish = async () => {
      const written = findNotebookAt(url)?.id;
      const kept = await this.notebooks.listRows(strategyId);
      const isOwn = kept.some(row => findNotebookAt(row.url)?.id === written);
      if (written && isOwn) await this.publisher.publishQuietly(ownerId, url);
    };
    void publish().catch((error: unknown) => this.logger.error(error));
  }

  // The research is shared by every version; a backtest or report is the current version's own
  private async findCurrentUrl(
    strategyId: string,
    kind: NotebookKind,
    { research, version }: Pick<StrategyRecord, "research" | "version">
  ) {
    if (kind === "research")
      return this.findResearchUrl(strategyId, { research, version });
    const kept = await this.notebooks.find(strategyId, kind, version);
    if (kept) return kept.url;
    return kind === "backtest" ? research?.result?.notebook.url : undefined;
  }
}

// Named as the Sandworm tools ask for them
const answerOf = ({
  url,
  workspaceId,
  id,
}: NonNullable<ReturnType<typeof findNotebookAt>>) => ({
  notebookUrl: url,
  notebookId: id,
  workspaceId,
});
