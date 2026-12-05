import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

import { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { findNotebookAt } from "@/features/strategies/notebooks/notebook-at";
import type { NotebookKind } from "@/features/strategies/notebooks/notebook.constants";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import type { ResearchRun } from "@/features/strategies/types/strategy-record";

import { findResearchNotebook } from "./conversation/research-notebook";
import { AgentMessageRow } from "./entities/agent-message.entity";

// Which notebook an agent works in. A strategy from before it had a folder keeps the notebooks it already has.
@Injectable()
export class AgentNotebooks {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly sandworm: SandwormApi,
    private readonly notebooks: StrategyNotebooks
  ) {}

  /// The research notebook the strategy has, or nothing when it has none yet
  async findResearchUrl(strategyId: string, backtest?: ResearchRun) {
    const kept = await this.notebooks.listRows(strategyId);
    const research = kept.find(({ kind }) => kind === "research");
    if (research) return research.url;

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
    const current = await this.findCurrentUrl(
      strategyId,
      kind,
      record.research
    );
    const found = current ? findNotebookAt(current) : undefined;
    if (found) return answerOf(found);

    const sandworm = await this.sandworm.as(ownerId);
    const made = await this.notebooks.open(sandworm, record, kind);
    return answerOf(made);
  }

  private async findCurrentUrl(
    strategyId: string,
    kind: NotebookKind,
    backtest?: ResearchRun
  ) {
    if (kind === "research") return this.findResearchUrl(strategyId, backtest);
    const kept = await this.notebooks.find(strategyId, kind);
    if (kept) return kept.url;
    return kind === "backtest" ? backtest?.result?.notebook.url : undefined;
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
